import React, { createContext, useContext, useState, useCallback } from "react";
import { X, CheckCircle, AlertTriangle, Info, XCircle } from "lucide-react";
import { cn } from "../../lib/utils";

const ToastContext = createContext(undefined);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((toast) => {
    const id = Math.random().toString(36).substr(2, 9);
    const newToast = { ...toast, id };

    setToasts((prev) => [...prev, newToast]);

    // Auto remove after duration
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, toast.duration || 4000);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);
  React.useEffect(() => {
    if (typeof window !== "undefined") {
      window.setToastProvider?.({ addToast, removeToast });
    }
  }, [addToast, removeToast]);
  const getIcon = (type) => {
    switch (type) {
      case "success":
        return <CheckCircle className="w-5 h-5 text-green-500" />;
      case "error":
        return <XCircle className="w-5 h-5 text-red-500" />;
      case "warning":
        return <AlertTriangle className="w-5 h-5 text-yellow-500" />;
      case "info":
        return <Info className="w-5 h-5 text-blue-500" />;
      default:
        return <Info className="w-5 h-5 text-blue-500" />;
    }
  };

  const getToastStyles = (type) => {
    switch (type) {
      case "success":
        return "border-green-200 bg-green-50 text-green-800";
      case "error":
        return "border-red-200 bg-red-50 text-red-800";
      case "warning":
        return "border-yellow-200 bg-yellow-50 text-yellow-800";
      case "info":
        return "border-blue-200 bg-blue-50 text-blue-800";
      default:
        return "border-gray-200 bg-white text-gray-800";
    }
  };

  return (
    <ToastContext.Provider value={{ addToast, removeToast }}>
      {children}
      <div className="fixed top-4 right-4 z-50 space-y-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={cn(
              "flex items-center gap-3 p-4 rounded-lg border shadow-lg max-w-md animate-in slide-in-from-top-full",
              getToastStyles(toast.type)
            )}
          >
            {getIcon(toast.type)}
            <span className="flex-1 text-sm font-medium">{toast.message}</span>
            <button
              onClick={() => removeToast(toast.id)}
              className="text-gray-400 hover:text-gray-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}

// Global toast provider reference
let globalToastProvider = null;

// Simple toast utility functions
export const toast = {
  success: (message, duration) => {
    if (globalToastProvider) {
      globalToastProvider.addToast({ type: "success", message, duration });
    } else if (typeof window !== "undefined") {
      const event = new CustomEvent("addToast", {
        detail: { type: "success", message, duration },
      });
      window.dispatchEvent(event);
    }
  },
  error: (message, duration) => {
    if (globalToastProvider) {
      globalToastProvider.addToast({ type: "error", message, duration });
    } else if (typeof window !== "undefined") {
      const event = new CustomEvent("addToast", {
        detail: { type: "error", message, duration },
      });
      window.dispatchEvent(event);
    }
  },
  warning: (message, duration) => {
    if (globalToastProvider) {
      globalToastProvider.addToast({ type: "warning", message, duration });
    } else if (typeof window !== "undefined") {
      const event = new CustomEvent("addToast", {
        detail: { type: "warning", message, duration },
      });
      window.dispatchEvent(event);
    }
  },
  info: (message, duration) => {
    if (globalToastProvider) {
      globalToastProvider.addToast({ type: "info", message, duration });
    } else if (typeof window !== "undefined") {
      const event = new CustomEvent("addToast", {
        detail: { type: "info", message, duration },
      });
      window.dispatchEvent(event);
    }
  },
};

// Global toast handler
if (typeof window !== "undefined") {
  const handleToastEvent = (event) => {
    if (globalToastProvider) {
      globalToastProvider.addToast(event.detail);
    }
  };

  window.addEventListener("addToast", handleToastEvent);

  // Set the toast provider reference
  window.setToastProvider = (provider) => {
    globalToastProvider = provider;
  };
}
