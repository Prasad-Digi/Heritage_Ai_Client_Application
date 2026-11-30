export type NavigationItem = 'home' | 'cameras' | 'live-monitoring' | 'incidents' | 'attendance' | 'compliance' | 'reports' | 'system-health' | 'admin';

export type UserRole = 'admin' | 'security-operator' | 'hr' | 'it' | 'executive';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
}

export interface CameraData {
  id: string;
  name: string;
  location: string;
  site: string;
  status: 'online' | 'offline' | 'maintenance' | 'error';
  type: 'dome' | 'bullet' | 'ptz' | 'indoor' | 'outdoor';
  resolution: string;
  lastSeen: string;
  uptime: string;
  alerts: number;
  tags: string[];
}

export interface Incident {
  id: string;
  title: string;
  type: 'security' | 'safety' | 'compliance' | 'technical';
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'investigating' | 'resolved' | 'closed';
  location: string;
  assignee: string;
  reporter: string;
  createdAt: string;
  updatedAt: string;
  description: string;
  tags: string[];
  comments: number;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  date: string;
  checkIn: string;
  checkOut: string;
  duration: string;
  status: 'present' | 'absent' | 'late' | 'early-leave' | 'overtime';
  location: string;
  cameraId: string;
}

export interface ComplianceViolation {
  id: string;
  type: 'ppe' | 'access' | 'safety' | 'behavioral';
  description: string;
  location: string;
  cameraId: string;
  employeeId?: string;
  employeeName?: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'detected' | 'reviewing' | 'resolved' | 'false-positive';
  timestamp: string;
  resolvedBy?: string;
  resolvedAt?: string;
  notes?: string;
}

export interface CameraFeed {
  id: string;
  name: string;
  location: string;
  status: 'live' | 'offline' | 'recording';
  alerts: Array<{
    type: string;
    severity: 'low' | 'medium' | 'high';
    timestamp: string;
  }>;
  thumbnail: string;
}