import React from "react";
import { useNavigate } from "react-router-dom";
import {
  Scale,
  Camera,
  AlertTriangle,
  ShieldOff,
  Building2,
  ChevronRight,
} from "lucide-react";
import { useBranch } from "../../context/branch-context";

const MiniCard = ({ icon: Icon, label, value, accent, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="group w-full flex items-center justify-between gap-3 px-3 py-3 rounded-lg border border-gray-200 bg-white hover:border-indigo-300 hover:shadow-sm transition-all text-left"
  >
    <div className="flex items-center gap-2 min-w-0">
      <div className={`p-1.5 rounded-md ${accent}`}>
        <Icon className="h-4 w-4" />
      </div>
      <span className="text-sm text-gray-600 truncate">{label}</span>
    </div>
    <div className="flex items-center gap-1 shrink-0">
      <span className="text-xl font-semibold text-gray-900">{value}</span>
      <ChevronRight className="h-4 w-4 text-gray-300 group-hover:text-indigo-500 transition-colors" />
    </div>
  </button>
);

export default function BranchComparison() {
  const navigate = useNavigate();
  const {
    branches,
    selectedBranch,
    setSelectedBranch,
    branchAlertCounts,
    alertsLoading,
  } = useBranch();

  const openBranch = (branchName, path, state) => {
    setSelectedBranch(branchName);
    navigate(path, state ? { state } : undefined);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center gap-2 mb-4">
          <Scale className="h-5 w-5 text-indigo-500" />
          <h2 className="text-lg font-semibold text-gray-900">
            Branch Comparison
          </h2>
        </div>

        {branches.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">
            No branches yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {branches.map((b) => {
              const isActive =
                b.name.trim().toLowerCase() ===
                (selectedBranch || "").trim().toLowerCase();
              const counts = branchAlertCounts?.get(b.name) || {
                incidents: 0,
                unauth: 0,
              };
              return (
                <div
                  key={b.name}
                  className={`flex flex-col gap-3 p-4 rounded-xl border transition-colors ${
                    isActive
                      ? "border-indigo-400 bg-indigo-50/70 ring-2 ring-indigo-200"
                      : "border-gray-200 bg-gray-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Building2
                        className={`h-5 w-5 shrink-0 ${
                          isActive ? "text-indigo-600" : "text-gray-400"
                        }`}
                      />
                      <h3
                        className="font-semibold text-gray-900 truncate"
                        title={b.name}
                      >
                        {b.name}
                      </h3>
                    </div>
                    {isActive && (
                      <span className="text-xs font-medium text-indigo-700 bg-indigo-100 rounded-full px-2 py-0.5 shrink-0">
                        Selected
                      </span>
                    )}
                  </div>

                  <div className="flex-1 flex flex-col gap-2">
                    <MiniCard
                      icon={Camera}
                      label="Cameras"
                      value={b.count}
                      accent="bg-blue-100 text-blue-600"
                      onClick={() =>
                        openBranch(b.name, "/cameras", { drillBranch: b.name })
                      }
                    />
                    <MiniCard
                      icon={AlertTriangle}
                      label="Open incidents"
                      value={alertsLoading ? "—" : counts.incidents}
                      accent="bg-orange-100 text-orange-600"
                      onClick={() => openBranch(b.name, "/incidents")}
                    />
                    <MiniCard
                      icon={ShieldOff}
                      label="Unauthorized alerts"
                      value={alertsLoading ? "—" : counts.unauth}
                      accent="bg-red-100 text-red-600"
                      onClick={() => openBranch(b.name, "/unauth-access")}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
