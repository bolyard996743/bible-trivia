"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

// Query strings can carry ?asOf and other values. Drop them before a page view is sent.
function stripAnalyticsSearch(event: BeforeSendEvent): BeforeSendEvent {
  const url = new URL(event.url);
  url.search = "";
  return { ...event, url: url.toString() };
}

export function WebAnalytics() {
  return <Analytics beforeSend={stripAnalyticsSearch} />;
}
