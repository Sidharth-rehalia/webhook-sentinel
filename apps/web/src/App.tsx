import { useEffect, useState } from "react";
import { EndpointsPage } from "./components/EndpointsPage";
import { Layout, type NavTab } from "./components/Layout";
import { OverviewPage } from "./components/OverviewPage";
import { WebhooksPage } from "./components/WebhooksPage";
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
      {activeTab === "overview" && <OverviewPage />}
      {activeTab === "endpoints" && <EndpointsPage />}
      {activeTab === "webhooks" && <WebhooksPage />}
    </Layout>
  );
}
