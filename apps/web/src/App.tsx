import { useEffect, useState } from "react";
import { Layout, type NavTab } from "./components/Layout";
import { OverviewPage } from "./components/OverviewPage";
import { api } from "./lib/api";

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [apiStatus, setApiStatus] = useState<"checking" | "online" | "offline">("checking");

  useEffect(() => {
    let mounted = true;

    const checkHealth = async () => {
      try {
        const res = await api.getHealth();
        if (mounted) {
          setApiStatus(res.status === "ok" ? "online" : "offline");
        }
      } catch {
        if (mounted) {
          setApiStatus("offline");
        }
      }
    };

    void checkHealth();
    const interval = window.setInterval(() => void checkHealth(), 30_000);
    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  }, []);

  return (
    <Layout activeTab={activeTab} onTabChange={setActiveTab} apiStatus={apiStatus}>
      {activeTab === "overview" ? (
        <OverviewPage />
      ) : (
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <h2 className="text-base font-semibold capitalize text-white">{activeTab}</h2>
          <p className="mt-1 text-sm text-slate-400">
            {activeTab === "endpoints" &&
              "Monitored endpoints table and create/edit modal are coming up next."}
            {activeTab === "webhooks" &&
              "Webhook event logs, JSON payload drawer, and one-click replay are coming up next."}
          </p>
        </div>
      )}
    </Layout>
  );
}
