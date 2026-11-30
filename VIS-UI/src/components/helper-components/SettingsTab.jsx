import React from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "../ui/card";

export function SettingsTab() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>System Settings</CardTitle>
        <CardDescription>
          Configure system-wide settings and preferences
        </CardDescription>
      </CardHeader>
      <CardContent>
        {/* Add your settings form or controls here */}
        <div className="text-gray-600 py-8 text-center">
          Settings configuration coming soon.
        </div>
      </CardContent>
    </Card>
  );
}
