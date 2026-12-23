/**
 * Curated Coding Interview Question Bank
 * Provides problem statements, input/output specifications, constraints,
 * language-specific starter templates, and test cases.
 */

const CODING_QUESTIONS = [
  {
    id: "two-sum",
    title: "Two Sum",
    difficulty: "Easy",
    category: "Array & Hash Table",
    description: `Given an array of integers \`nums\` and an integer \`target\`, return the indices of the two numbers such that they add up to \`target\`.

You may assume that each input would have exactly one solution, and you may not use the same element twice. You can return the answer in any order.`,
    examples: [
      {
        input: "[2,7,11,15]\n9",
        output: "[0,1]",
        explanation: "Because nums[0] + nums[1] == 9, we return [0, 1].",
      },
      {
        input: "[3,2,4]\n6",
        output: "[1,2]",
        explanation: "Because nums[1] + nums[2] == 6, we return [1, 2].",
      },
      {
        input: "[3,3]\n6",
        output: "[0,1]",
        explanation: "Because nums[0] + nums[1] == 6, we return [0, 1].",
      },
    ],
    constraints: [
      "2 <= nums.length <= 10^4",
      "-10^9 <= nums[i] <= 10^9",
      "-10^9 <= target <= 10^9",
      "Only one valid answer exists.",
    ],
    starterCode: {
      javascript: `// Two Sum
// Read input: Line 1 = JSON array of numbers, Line 2 = target integer
const fs = require('fs');

function twoSum(nums, target) {
  const map = new Map();
  for (let i = 0; i < nums.length; i++) {
    const diff = target - nums[i];
    if (map.has(diff)) {
      return [map.get(diff), i];
    }
    map.set(nums[i], i);
  }
  return [];
}

const input = fs.readFileSync(0, 'utf-8').trim().split('\\n');
if (input.length >= 2) {
  const nums = JSON.parse(input[0]);
  const target = parseInt(input[1], 10);
  console.log(JSON.stringify(twoSum(nums, target)));
}
`,
      python: `# Two Sum
# Read input: Line 1 = JSON array of numbers, Line 2 = target integer
import sys
import json

def two_sum(nums, target):
    seen = {}
    for i, num in enumerate(nums):
        diff = target - num
        if diff in seen:
            return [seen[diff], i]
        seen[num] = i
    return []

if __name__ == "__main__":
    lines = sys.stdin.read().strip().splitlines()
    if len(lines) >= 2:
        nums = json.loads(lines[0])
        target = int(lines[1])
        print(json.dumps(two_sum(nums, target)))
`,
      java: `// Two Sum
import java.util.*;

public class Main {
    public static int[] twoSum(int[] nums, int target) {
        Map<Integer, Integer> map = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            int complement = target - nums[i];
            if (map.containsKey(complement)) {
                return new int[] { map.get(complement), i };
            }
            map.put(nums[i], i);
        }
        return new int[0];
    }

    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (sc.hasNextLine()) {
            String line1 = sc.nextLine().replaceAll("[\\[\\]\\\\s]", "");
            String[] parts = line1.split(",");
            int[] nums = new int[parts.length];
            for (int i = 0; i < parts.length; i++) nums[i] = Integer.parseInt(parts[i]);
            int target = sc.nextInt();
            int[] res = twoSum(nums, target);
            System.out.println("[" + res[0] + "," + res[1] + "]");
        }
    }
}
`,
      cpp: `// Two Sum
#include <iostream>
#include <vector>
#include <unordered_map>
#include <string>
#include <sstream>

using namespace std;

vector<int> twoSum(vector<int>& nums, int target) {
    unordered_map<int, int> seen;
    for (int i = 0; i < nums.size(); i++) {
        int diff = target - nums[i];
        if (seen.find(diff) != seen.end()) {
            return { seen[diff], i };
        }
        seen[nums[i]] = i;
    }
    return {};
}

int main() {
    string line;
    if (getline(cin, line)) {
        vector<int> nums;
        string numStr = "";
        for (char c : line) {
            if (isdigit(c) || c == '-') numStr += c;
            else if (c == ',' || c == ']') {
                if (!numStr.empty()) {
                    nums.push_back(stoi(numStr));
                    numStr = "";
                }
            }
        }
        int target;
        if (cin >> target) {
            vector<int> res = twoSum(nums, target);
            if (res.size() == 2) cout << "[" << res[0] << "," << res[1] << "]" << endl;
        }
    }
    return 0;
}
`,
    },
    testCases: [
      {
        input: "[2,7,11,15]\n9",
        expectedOutput: "[0,1]",
        isHidden: false,
      },
      {
        input: "[3,2,4]\n6",
        expectedOutput: "[1,2]",
        isHidden: false,
      },
      {
        input: "[3,3]\n6",
        expectedOutput: "[0,1]",
        isHidden: false,
      },
      {
        input: "[1,5,8,12,20]\n13",
        expectedOutput: "[1,2]",
        isHidden: true,
      },
    ],
  },
  {
    id: "valid-palindrome",
    title: "Valid Palindrome",
    difficulty: "Easy",
    category: "Strings & Two Pointers",
    description: `A phrase is a palindrome if, after converting all uppercase letters into lowercase letters and removing all non-alphanumeric characters, it reads the same forward and backward. Alphanumeric characters include letters and numbers.

Given a string \`s\`, return \`true\` if it is a palindrome, or \`false\` otherwise.`,
    examples: [
      {
        input: "A man, a plan, a canal: Panama",
        output: "true",
        explanation: '"amanaplanacanalpanama" is a palindrome.',
      },
      {
        input: "race a car",
        output: "false",
        explanation: '"raceacar" is not a palindrome.',
      },
      {
        input: " ",
        output: "true",
        explanation: 's is an empty string "" after removing non-alphanumeric characters. Since an empty string reads the same forward and backward, it is a palindrome.',
      },
    ],
    constraints: [
      "1 <= s.length <= 2 * 10^5",
      "s consists only of printable ASCII characters.",
    ],
    starterCode: {
      javascript: `// Valid Palindrome
const fs = require('fs');

function isPalindrome(s) {
  const cleaned = s.toLowerCase().replace(/[^a-z0-9]/g, '');
  let left = 0, right = cleaned.length - 1;
  while (left < right) {
    if (cleaned[left] !== cleaned[right]) return false;
    left++;
    right--;
  }
  return true;
}

const input = fs.readFileSync(0, 'utf-8');
console.log(isPalindrome(input) ? "true" : "false");
`,
      python: `# Valid Palindrome
import sys
import re

def is_palindrome(s: str) -> bool:
    cleaned = re.sub(r'[^a-zA-Z0-9]', '', s).lower()
    return cleaned == cleaned[::-1]

if __name__ == "__main__":
    s = sys.stdin.read()
    print("true" if is_palindrome(s) else "false")
`,
      java: `// Valid Palindrome
import java.util.*;

public class Main {
    public static boolean isPalindrome(String s) {
        String cleaned = s.replaceAll("[^a-zA-Z0-9]", "").toLowerCase();
        int left = 0, right = cleaned.length() - 1;
        while (left < right) {
            if (cleaned.charAt(left) != cleaned.charAt(right)) return false;
            left++;
            right--;
        }
        return true;
    }

    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        StringBuilder sb = new StringBuilder();
        while (sc.hasNextLine()) {
            sb.append(sc.nextLine());
        }
        System.out.println(isPalindrome(sb.toString()) ? "true" : "false");
    }
}
`,
      cpp: `// Valid Palindrome
#include <iostream>
#include <string>
#include <cctype>

using namespace std;

bool isPalindrome(const string& s) {
    int left = 0, right = (int)s.size() - 1;
    while (left < right) {
        while (left < right && !isalnum(s[left])) left++;
        while (left < right && !isalnum(s[right])) right--;
        if (tolower(s[left]) != tolower(s[right])) return false;
        left++;
        right--;
    }
    return true;
}

int main() {
    string s;
    getline(cin, s);
    cout << (isPalindrome(s) ? "true" : "false") << endl;
    return 0;
}
`,
    },
    testCases: [
      {
        input: "A man, a plan, a canal: Panama",
        expectedOutput: "true",
        isHidden: false,
      },
      {
        input: "race a car",
        expectedOutput: "false",
        isHidden: false,
      },
      {
        input: " ",
        expectedOutput: "true",
        isHidden: false,
      },
      {
        input: "0P",
        expectedOutput: "false",
        isHidden: true,
      },
    ],
  },
  {
    id: "reverse-string",
    title: "Reverse String",
    difficulty: "Easy",
    category: "Strings",
    description: `Write a function that reverses a string. The input string is given as a single line. Return the reversed string.`,
    examples: [
      {
        input: "hello",
        output: "olleh",
        explanation: "Reversing 'hello' produces 'olleh'.",
      },
      {
        input: "Interviqo",
        output: "oqivretnI",
        explanation: "Reversing 'Interviqo' produces 'oqivretnI'.",
      },
    ],
    constraints: [
      "1 <= s.length <= 10^5",
      "s consists of printable ASCII characters.",
    ],
    starterCode: {
      javascript: `// Reverse String
const fs = require('fs');

function reverseString(s) {
  return s.split('').reverse().join('');
}

const input = fs.readFileSync(0, 'utf-8').trim();
console.log(reverseString(input));
`,
      python: `# Reverse String
import sys

def reverse_string(s: str) -> str:
    return s[::-1]

if __name__ == "__main__":
    line = sys.stdin.read().strip()
    print(reverse_string(line))
`,
      java: `// Reverse String
import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (sc.hasNextLine()) {
            String s = sc.nextLine().trim();
            System.out.println(new StringBuilder(s).reverse().toString());
        }
    }
}
`,
      cpp: `// Reverse String
#include <iostream>
#include <string>
#include <algorithm>

using namespace std;

int main() {
    string s;
    if (getline(cin, s)) {
        reverse(s.begin(), s.end());
        cout << s << endl;
    }
    return 0;
}
`,
    },
    testCases: [
      {
        input: "hello",
        expectedOutput: "olleh",
        isHidden: false,
      },
      {
        input: "Interviqo",
        expectedOutput: "oqivretnI",
        isHidden: false,
      },
      {
        input: "racecar",
        expectedOutput: "racecar",
        isHidden: false,
      },
    ],
  },
  {
    id: "longest-unique-substring",
    title: "Longest Substring Without Repeating Characters",
    difficulty: "Medium",
    category: "Sliding Window",
    description: `Given a string \`s\`, find the length of the longest substring without duplicate characters.`,
    examples: [
      {
        input: "abcabcbb",
        output: "3",
        explanation: 'The answer is "abc", with the length of 3.',
      },
      {
        input: "bbbbb",
        output: "1",
        explanation: 'The answer is "b", with the length of 1.',
      },
      {
        input: "pwwkew",
        output: "3",
        explanation: 'The answer is "wke", with the length of 3.',
      },
    ],
    constraints: [
      "0 <= s.length <= 5 * 10^4",
      "s consists of English letters, digits, symbols and spaces.",
    ],
    starterCode: {
      javascript: `// Longest Substring Without Repeating Characters
const fs = require('fs');

function lengthOfLongestSubstring(s) {
  let maxLength = 0;
  let left = 0;
  const set = new Set();

  for (let right = 0; right < s.length; right++) {
    while (set.has(s[right])) {
      set.delete(s[left]);
      left++;
    }
    set.add(s[right]);
    maxLength = Math.max(maxLength, right - left + 1);
  }
  return maxLength;
}

const input = fs.readFileSync(0, 'utf-8').replace(/[\\r\\n]/g, '');
console.log(lengthOfLongestSubstring(input));
`,
      python: `# Longest Substring Without Repeating Characters
import sys

def length_of_longest_substring(s: str) -> int:
    char_map = {}
    max_len = 0
    left = 0
    for right, c in enumerate(s):
        if c in char_map and char_map[c] >= left:
            left = char_map[c] + 1
        char_map[c] = right
        max_len = max(max_len, right - left + 1)
    return max_len

if __name__ == "__main__":
    line = sys.stdin.read().rstrip('\\r\\n')
    print(length_of_longest_substring(line))
`,
      java: `// Longest Substring Without Repeating Characters
import java.util.*;

public class Main {
    public static int lengthOfLongestSubstring(String s) {
        int max = 0, left = 0;
        Map<Character, Integer> map = new HashMap<>();
        for (int right = 0; right < s.length(); right++) {
            char c = s.charAt(right);
            if (map.containsKey(c) && map.get(c) >= left) {
                left = map.get(c) + 1;
            }
            map.put(c, right);
            max = Math.max(max, right - left + 1);
        }
        return max;
    }

    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        String s = sc.hasNextLine() ? sc.nextLine().replaceAll("[\\r\\n]", "") : "";
        System.out.println(lengthOfLongestSubstring(s));
    }
}
`,
      cpp: `// Longest Substring Without Repeating Characters
#include <iostream>
#include <string>
#include <unordered_map>
#include <algorithm>

using namespace std;

int lengthOfLongestSubstring(const string& s) {
    unordered_map<char, int> map;
    int maxLen = 0, left = 0;
    for (int right = 0; right < s.size(); right++) {
        char c = s[right];
        if (map.count(c) && map[c] >= left) {
            left = map[c] + 1;
        }
        map[c] = right;
        maxLen = max(maxLen, right - left + 1);
    }
    return maxLen;
}

int main() {
    string s;
    if (getline(cin, s)) {
        cout << lengthOfLongestSubstring(s) << endl;
    } else {
        cout << 0 << endl;
    }
    return 0;
}
`,
    },
    testCases: [
      {
        input: "abcabcbb",
        expectedOutput: "3",
        isHidden: false,
      },
      {
        input: "bbbbb",
        expectedOutput: "1",
        isHidden: false,
      },
      {
        input: "pwwkew",
        expectedOutput: "3",
        isHidden: false,
      },
      {
        input: "au",
        expectedOutput: "2",
        isHidden: true,
      },
    ],
  },
];

function getQuestionById(id) {
  return CODING_QUESTIONS.find((q) => q.id === id) || CODING_QUESTIONS[0];
}

function getAllQuestions() {
  return CODING_QUESTIONS.map((q) => ({
    id: q.id,
    title: q.title,
    difficulty: q.difficulty,
    category: q.category,
    description: q.description,
    examples: q.examples,
    constraints: q.constraints,
    starterCode: q.starterCode,
    testCasesCount: q.testCases.length,
    publicTestCases: q.testCases.filter((tc) => !tc.isHidden),
  }));
}

module.exports = {
  CODING_QUESTIONS,
  getQuestionById,
  getAllQuestions,
};
