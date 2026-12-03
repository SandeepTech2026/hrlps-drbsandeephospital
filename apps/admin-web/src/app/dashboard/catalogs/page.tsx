"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Building2, FlaskConical, Pill, Stethoscope } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { DepartmentsTab } from "./_components/departments-tab";
import { ServicesTab } from "./_components/services-tab";
import { LabTestsTab } from "./_components/labtests-tab";
import { MedicinesTab } from "./_components/medicines-tab";

// The Services list holds procedures, scans and other charges. Nothing in the
// outpatient release bills those, so the tab stays hidden until the procedure
// billing module is released (lab tests have their own tab). Set to true then.
const SERVICES_TAB_AVAILABLE = false;

const ALL_TABS = [
  { id: "departments", label: "Departments", icon: Building2 },
  { id: "services", label: "Services", icon: Stethoscope },
  { id: "labtests", label: "Lab Tests", icon: FlaskConical },
  { id: "medicines", label: "Medicines", icon: Pill },
] as const;

type TabId = (typeof ALL_TABS)[number]["id"];

const TABS = ALL_TABS.filter((tab) => tab.id !== "services" || SERVICES_TAB_AVAILABLE);

export default function CatalogsPage() {
  const [activeTab, setActiveTab] = useState<TabId>("departments");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Clinical Catalogs</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Manage departments, lab tests and the medicine catalog
        </p>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        <Card className="lg:w-56 bg-card/50 backdrop-blur-sm h-fit">
          <CardContent className="p-3">
            <nav className="space-y-1">
              {TABS.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center px-3 py-2.5 text-sm font-medium rounded-lg transition-colors ${
                    activeTab === tab.id
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  }`}
                >
                  <tab.icon className={`h-4 w-4 mr-3 ${activeTab === tab.id ? "text-primary-foreground" : "text-muted-foreground"}`} />
                  {tab.label}
                </button>
              ))}
            </nav>
          </CardContent>
        </Card>

        <motion.div key={activeTab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="flex-1 min-w-0">
          {activeTab === "departments" && <DepartmentsTab />}
          {activeTab === "services" && SERVICES_TAB_AVAILABLE && <ServicesTab />}
          {activeTab === "labtests" && <LabTestsTab />}
          {activeTab === "medicines" && <MedicinesTab />}
        </motion.div>
      </div>
    </div>
  );
}
