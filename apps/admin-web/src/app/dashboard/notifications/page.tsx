"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { LayoutTemplate, History } from "lucide-react";
import { TemplatesTab } from "./_components/templates-tab";
import { LogsTab } from "./_components/logs-tab";

const TABS = [
  { id: "templates", label: "Templates", icon: LayoutTemplate },
  { id: "logs", label: "Logs", icon: History },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function NotificationsPage() {
  const [activeTab, setActiveTab] = useState<TabId>("templates");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Notifications</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Manage message templates and review the sent-notification history</p>
      </div>

      <div className="flex items-center rounded-lg border border-border p-1 w-fit">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
              activeTab === tab.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"
            }`}
          >
            <tab.icon className="h-4 w-4" /> {tab.label}
          </button>
        ))}
      </div>

      <motion.div key={activeTab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
        {activeTab === "templates" && <TemplatesTab />}
        {activeTab === "logs" && <LogsTab />}
      </motion.div>
    </div>
  );
}
