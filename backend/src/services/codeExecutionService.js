/**
 * Isolated Sandboxed Code Execution Service
 *
 * Dispatches candidate code to an isolated sandbox (Judge0 CE / external runner).
 * Under NO circumstances is submitted code ever evaluated directly on the Interviqo Node host.
 */

const JUDGE0_LANGUAGE_IDS = {
  javascript: 97, // Node.js 20.17.0
  python: 100, // Python 3.12.5
  java: 91, // JDK 17.0.6
  cpp: 105, // GCC 14.1.0
};

const DEFAULT_TIMEOUT_MS = parseInt(process.env.CODE_EXECUTION_TIMEOUT_MS || "6000", 10);
const JUDGE0_BASE_URL = (process.env.JUDGE0_API_URL || "https://ce.judge0.com").replace(/\/$/, "");

/**
 * Execute a single code run with given stdin input in isolated sandbox
 */
async function executeSingleRun({ code, language, stdin = "", timeoutMs = DEFAULT_TIMEOUT_MS }) {
  if (!code || typeof code !== "string" || !code.trim()) {
    const err = new Error("Code cannot be empty");
    err.statusCode = 400;
    throw err;
  }

  if (code.length > 50000) {
    const err = new Error("Source code exceeds maximum limit of 50,000 characters");
    err.statusCode = 400;
    throw err;
  }

  const langKey = language?.toLowerCase();
  const languageId = JUDGE0_LANGUAGE_IDS[langKey];
  if (!languageId) {
    const err = new Error(`Unsupported programming language: '${language}'. Supported: javascript, python, java, cpp`);
    err.statusCode = 400;
    throw err;
  }

  const payload = {
    language_id: languageId,
    source_code: code,
    stdin: String(stdin || ""),
    cpu_time_limit: Math.max(1, Math.ceil(timeoutMs / 1000)),
    wall_time_limit: Math.max(2, Math.ceil((timeoutMs * 1.5) / 1000)),
    max_memory_limit: 128000, // 128 MB
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs + 3000);

  try {
    const res = await fetch(`${JUDGE0_BASE_URL}/submissions?base64_encoded=false&wait=true`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.JUDGE0_API_KEY ? { "X-RapidAPI-Key": process.env.JUDGE0_API_KEY } : {}),
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Sandbox execution failed with HTTP ${res.status}: ${errText}`);
    }

    const data = await res.json();

    const stdout = (data.stdout || "").trim();
    const stderr = (data.stderr || data.compile_output || data.message || "").trim();
    const statusId = data.status?.id;
    const statusDesc = data.status?.description || "Unknown";
    const executionTimeMs = data.time ? Math.round(parseFloat(data.time) * 1000) : 0;
    const memoryKb = data.memory || 0;

    let runStatus = "SUCCESS";
    if (statusId === 3) {
      runStatus = "SUCCESS";
    } else if (statusId === 5) {
      runStatus = "TIMEOUT";
    } else if (statusId === 6) {
      runStatus = "COMPILATION_ERROR";
    } else if (statusId >= 7) {
      runStatus = "RUNTIME_ERROR";
    }

    return {
      success: true,
      status: runStatus,
      statusDescription: statusDesc,
      stdout,
      stderr,
      executionTimeMs,
      memoryKb,
      exitCode: data.exit_code,
    };
  } catch (err) {
    clearTimeout(timer);

    // If sandbox service is unreachable or network is restricted, provide clean offline fallback
    if (err.name === "AbortError") {
      return {
        success: false,
        status: "TIMEOUT",
        statusDescription: `Time Limit Exceeded (${timeoutMs}ms)`,
        stdout: "",
        stderr: "Execution aborted: Time limit exceeded",
        executionTimeMs: timeoutMs,
        memoryKb: 0,
        exitCode: 124,
      };
    }

    // Return structured sandbox communication error
    return {
      success: false,
      status: "SANDBOX_UNAVAILABLE",
      statusDescription: "Sandbox Execution Service Unavailable",
      stdout: "",
      stderr: `Code sandbox error: ${err.message}`,
      executionTimeMs: 0,
      memoryKb: 0,
      exitCode: 1,
    };
  }
}

/**
 * Execute code against multiple test cases and compute evaluation results
 */
async function executeBatchTestCases({ code, language, testCases = [], timeoutMs = DEFAULT_TIMEOUT_MS }) {
  if (!Array.isArray(testCases) || testCases.length === 0) {
    const single = await executeSingleRun({ code, language, stdin: "", timeoutMs });
    return {
      status: single.status === "SUCCESS" ? "PASSED" : "ERROR",
      passedCount: single.status === "SUCCESS" ? 1 : 0,
      totalCount: 1,
      testCaseResults: [
        {
          testCaseIndex: 0,
          passed: single.status === "SUCCESS",
          input: "",
          expectedOutput: "",
          actualOutput: single.stdout,
          error: single.stderr,
          executionTimeMs: single.executionTimeMs,
        },
      ],
      stdout: single.stdout,
      stderr: single.stderr,
      executionTimeMs: single.executionTimeMs,
      memoryKb: single.memoryKb,
    };
  }

  let passedCount = 0;
  const testCaseResults = [];
  let totalTimeMs = 0;
  let maxMemoryKb = 0;
  let accumulatedStderr = "";
  let overallStatus = "PASSED";

  for (let i = 0; i < testCases.length; i++) {
    const tc = testCases[i];
    const runResult = await executeSingleRun({
      code,
      language,
      stdin: tc.input || "",
      timeoutMs,
    });

    totalTimeMs += runResult.executionTimeMs;
    maxMemoryKb = Math.max(maxMemoryKb, runResult.memoryKb);

    if (runResult.stderr) {
      accumulatedStderr += (accumulatedStderr ? "\n" : "") + runResult.stderr;
    }

    const actualTrimmed = (runResult.stdout || "").trim().replace(/\r\n/g, "\n");
    const expectedTrimmed = (tc.expectedOutput || "").trim().replace(/\r\n/g, "\n");

    const isMatch = runResult.status === "SUCCESS" && actualTrimmed === expectedTrimmed;

    if (isMatch) {
      passedCount++;
    } else if (runResult.status === "TIMEOUT") {
      overallStatus = "TIMEOUT";
    } else if (runResult.status === "SANDBOX_UNAVAILABLE") {
      overallStatus = "ERROR";
    } else if (overallStatus !== "TIMEOUT") {
      overallStatus = "FAILED";
    }

    testCaseResults.push({
      testCaseIndex: i,
      passed: isMatch,
      isHidden: !!tc.isHidden,
      input: tc.isHidden ? "[Hidden Test Case]" : tc.input,
      expectedOutput: tc.isHidden ? "[Hidden Expected Output]" : tc.expectedOutput,
      actualOutput: tc.isHidden && !isMatch ? "[Hidden Actual Output]" : actualTrimmed,
      error: runResult.stderr || (isMatch ? "" : `Output mismatch. Expected: "${expectedTrimmed}", Got: "${actualTrimmed}"`),
      executionTimeMs: runResult.executionTimeMs,
    });
  }

  if (passedCount === testCases.length) {
    overallStatus = "PASSED";
  }

  return {
    status: overallStatus,
    passedCount,
    totalCount: testCases.length,
    testCaseResults,
    stdout: testCaseResults.map((t, idx) => `Case #${idx + 1}: ${t.passed ? "PASSED" : "FAILED"}`).join("\n"),
    stderr: accumulatedStderr,
    executionTimeMs: totalTimeMs,
    memoryKb: maxMemoryKb,
  };
}

module.exports = {
  JUDGE0_LANGUAGE_IDS,
  executeSingleRun,
  executeBatchTestCases,
};
