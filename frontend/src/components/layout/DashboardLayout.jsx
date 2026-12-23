import { useState } from "react";
import { Outlet } from "react-router-dom";
import Sidebar from "./Sidebar";
import TopNavbar from "./TopNavbar";
import { useTheme } from "../../hooks/useTheme";
import AIChatbotWidget from "../chatbot/AIChatbotWidget";

function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { isDark } = useTheme();

  return (
    <div className={`iq-dashboard ${isDark ? "iq-theme-dark" : ""}`}>
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="iq-dashboard-main">
        <TopNavbar onMenuClick={() => setSidebarOpen(true)} />
        <main className="iq-content">
          <Outlet />
        </main>
      </div>
      {/* Day 8 – Module G: Role-Aware Grounded AI Chatbot Widget */}
      <AIChatbotWidget />
    </div>
  );
}

export default DashboardLayout;
