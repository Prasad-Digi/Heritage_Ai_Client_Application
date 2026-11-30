import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
} from "react";
import { pusher } from "../context/pusher";
import { getOfflineData, setOfflineData } from "../utils/offline-services";

const RealtimeContext = createContext();

export const useRealtime = () => {
  const context = useContext(RealtimeContext);
  // if (!context) {
  //   throw new Error("useRealtime must be used within RealtimeProvider");
  // }
  return context;
};

export const RealtimeProvider = ({ children }) => {
  const [unseenCounts, setUnseenCounts] = useState(() => {
    const saved = getOfflineData("unseenCounts");
    return saved && typeof saved === "object"
      ? saved
      : { incidents: 0, attendance: 0, unauthUsers: 0 };
  });

  const [newIncidents, setNewIncidents] = useState([]);
  const [newAttendanceLogs, setNewAttendanceLogs] = useState([]);
  const [newUnauthUsers, setNewUnauthUsers] = useState([]);
  const [activeScreens, setActiveScreens] = useState({
    incidents: false,
    attendance: false,
    unauth: false,
  });
  const [evidenceEvent, setEvidenceEvent] = useState({});

  const channelRef = useRef(null);
  const loadedIncidentIds = useRef(new Set());
  const loadedLogIds = useRef(new Set());
  const loadedunauthUsersIds = useRef(new Set());
  const currentUserRef = useRef(null);

  useEffect(() => {
    setOfflineData("unseenCounts", unseenCounts);
  }, [unseenCounts]);

  useEffect(() => {
    const user = getOfflineData("user");
    currentUserRef.current = user;

    if (!user?.orgId) return;

    const channel = pusher.subscribe(user.orgId);
    channelRef.current = channel;

    // Listen for new incidents
    channel.bind("new-incident", (incident) => {
      if (!loadedIncidentIds.current.has(incident.id || incident._id)) {
        const incidentId = incident.id || incident._id;
        loadedIncidentIds.current.add(incidentId);

        setNewIncidents((prev) => [incident, ...prev]);

        if (!activeScreens.incidents) {
          setUnseenCounts((prev) => ({
            ...prev,
            incidents: prev.incidents + 1,
          }));
        }
      }
    });

    // Listen for new attendance logs
    channel.bind("new-log", (log) => {
      if (!loadedLogIds.current.has(log.id || log._id)) {
        const logId = log.id || log._id;
        loadedLogIds.current.add(logId);

        setNewAttendanceLogs((prev) => [log, ...prev]);

        if (!activeScreens.attendance) {
          setUnseenCounts((prev) => ({
            ...prev,
            attendance: prev.attendance + 1,
          }));
        }
      }
    });
    channel.bind("unauthorized-access", (unauth) => {
      if (!loadedunauthUsersIds.current.has(unauth.id || unauth._id)) {
        const incidentId = unauth.id || unauth._id;
        loadedunauthUsersIds.current.add(incidentId);

        setNewUnauthUsers((prev) => [unauth, ...prev]);

        if (!activeScreens.unauth) {
          setUnseenCounts((prev) => ({
            ...prev,
            unauth: prev.unauth + 1,
          }));
        }
      }
    });
    channel.bind("unauthorized-evidence", (unauth) => {
      setEvidenceEvent(unauth);
    });

    return () => {
      if (channelRef.current) {
        channelRef.current.unbind_all();
        channelRef.current.unsubscribe();
      }
    };
  }, [activeScreens]);

  const setScreenActive = (screen, isActive) => {
    setActiveScreens((prev) => ({
      ...prev,
      [screen]: isActive,
    }));

    if (isActive) {
      setUnseenCounts((prev) => ({
        ...prev,
        [screen]: 0,
      }));
    }
  };

  const markIncidentsAsSeen = () =>
    setUnseenCounts((prev) => ({ ...prev, incidents: 0 }));

  const markAttendanceAsSeen = () =>
    setUnseenCounts((prev) => ({ ...prev, attendance: 0 }));
  const markUnauthAsSeen = () =>
    setUnseenCounts((prev) => ({ ...prev, unauthUsers: 0 }));
  const clearNewIncidents = () => setNewIncidents([]);
  const clearNewAttendanceLogs = () => setNewAttendanceLogs([]);
  const clearUnauthUsersLogs = () => setNewUnauthUsers([]);

  const value = {
    unseenCounts,
    newIncidents,
    newAttendanceLogs,
    newUnauthUsers,
    setScreenActive,
    markIncidentsAsSeen,
    markAttendanceAsSeen,
    markUnauthAsSeen,
    clearNewIncidents,
    clearNewAttendanceLogs,
    clearUnauthUsersLogs,
    loadedIncidentIds: loadedIncidentIds.current,
    loadedLogIds: loadedLogIds.current,
    loadedunauthUsersIds: loadedunauthUsersIds.current,
    evidenceEvent,
    setEvidenceEvent,
  };

  return (
    <RealtimeContext.Provider value={value}>
      {children}
    </RealtimeContext.Provider>
  );
};
