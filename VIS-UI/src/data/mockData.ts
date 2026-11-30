import { CameraData, Incident, AttendanceRecord, ComplianceViolation, CameraFeed } from '../types';

export const mockCameras: CameraData[] = [
  {
    id: 'CAM-001',
    name: 'Main Entrance - East',
    location: 'Building A - Level 1',
    site: 'Corporate HQ',
    status: 'online',
    type: 'dome',
    resolution: '4K',
    lastSeen: 'Live',
    uptime: '99.8%',
    alerts: 0,
    tags: ['entrance', 'critical', 'facial-recognition']
  },
  {
    id: 'CAM-002',
    name: 'Server Room Access',
    location: 'Building B - Basement',
    site: 'Corporate HQ',
    status: 'offline',
    type: 'bullet',
    resolution: '1080p',
    lastSeen: '2 hours ago',
    uptime: '95.2%',
    alerts: 1,
    tags: ['server-room', 'critical', 'motion-detection']
  },
  {
    id: 'CAM-003',
    name: 'Parking Lot - North',
    location: 'External - North Side',
    site: 'Corporate HQ',
    status: 'online',
    type: 'ptz',
    resolution: '4K',
    lastSeen: 'Live',
    uptime: '98.5%',
    alerts: 2,
    tags: ['parking', 'outdoor', 'license-plate']
  },
  {
    id: 'CAM-004',
    name: 'Reception Desk',
    location: 'Building A - Level 1',
    site: 'Corporate HQ',
    status: 'maintenance',
    type: 'indoor',
    resolution: '1080p',
    lastSeen: '30 minutes ago',
    uptime: '97.1%',
    alerts: 0,
    tags: ['reception', 'visitor-management']
  },
  {
    id: 'CAM-005',
    name: 'Manufacturing Floor',
    location: 'Building C - Level 2',
    site: 'Factory',
    status: 'online',
    type: 'bullet',
    resolution: '4K',
    lastSeen: 'Live',
    uptime: '99.2%',
    alerts: 3,
    tags: ['manufacturing', 'ppe-detection', 'safety']
  },
  {
    id: 'CAM-006',
    name: 'Emergency Exit - South',
    location: 'Building A - Level 1',
    site: 'Corporate HQ',
    status: 'error',
    type: 'dome',
    resolution: '1080p',
    lastSeen: '4 hours ago',
    uptime: '89.3%',
    alerts: 1,
    tags: ['emergency-exit', 'critical']
  }
];

export const mockIncidents: Incident[] = [
  {
    id: 'INC-001',
    title: 'Unauthorized Access Attempt - Server Room',
    type: 'security',
    severity: 'high',
    status: 'investigating',
    location: 'Building B - Basement',
    assignee: 'Sarah Security',
    reporter: 'System Alert',
    createdAt: '2024-01-15 14:30',
    updatedAt: '2024-01-15 15:45',
    description: 'Motion detected in server room during off-hours. Badge access attempted but failed.',
    tags: ['after-hours', 'server-room', 'badge-failure'],
    comments: 3
  },
  {
    id: 'INC-002',
    title: 'PPE Violation - Manufacturing Floor',
    type: 'safety',
    severity: 'medium',
    status: 'open',
    location: 'Building C - Level 2',
    assignee: 'Mike HR',
    reporter: 'AI Detection System',
    createdAt: '2024-01-15 09:15',
    updatedAt: '2024-01-15 09:15',
    description: 'Employee observed without required safety helmet in manufacturing area.',
    tags: ['ppe', 'safety', 'manufacturing'],
    comments: 1
  },
  {
    id: 'INC-003',
    title: 'Suspicious Vehicle in Parking Lot',
    type: 'security',
    severity: 'low',
    status: 'resolved',
    location: 'External - North Side',
    assignee: 'Sarah Security',
    reporter: 'Security Guard',
    createdAt: '2024-01-14 22:00',
    updatedAt: '2024-01-15 08:30',
    description: 'Unknown vehicle parked overnight. Investigation revealed it belongs to new employee.',
    tags: ['parking', 'vehicle', 'overnight'],
    comments: 5
  }
];

export const mockAttendanceRecords = [
  {
    id: "1",
    orgId: "ORG-001",
    userId: "EMP-001",
    userName: "John Smith",
    department: { id: "DEP-001", name: "Engineering" },
    shiftId: { id: "SHIFT-001", name: "Morning Shift" },
    expectedCheckIn: "09:00",
    expectedCheckOut: "17:00",
    checkInTime: "2025-01-15T08:45:00",
    checkOutTime: "2025-01-15T17:30:00",
    status: "PRESENT",
    location: "Main Entrance",
    checkInsAndOuts: [
      { type: "CHECK_IN", time: "2025-01-15T08:45:00", _id: "log-1a" },
      { type: "CHECK_OUT", time: "2025-01-15T12:30:00", _id: "log-1b" },
      { type: "CHECK_IN", time: "2025-01-15T13:15:00", _id: "log-1c" },
      { type: "CHECK_OUT", time: "2025-01-15T17:30:00", _id: "log-1d" },
    ],
    onPremiseTime: "8h 45m",
    createdAt: "2025-01-15T18:00:00",
    updatedAt: "2025-01-15T18:00:00",
  },
  {
    id: "2",
    orgId: "ORG-001",
    userId: "EMP-002",
    userName: "Sarah Johnson",
    department: { id: "DEP-002", name: "Security" },
    shiftId: { id: "SHIFT-002", name: "Day Shift" },
    expectedCheckIn: "07:00",
    expectedCheckOut: "15:00",
    checkInTime: "2025-01-15T07:00:00",
    checkOutTime: "2025-01-15T15:00:00",
    status: "PRESENT",
    location: "Security Gate",
    checkInsAndOuts: [
      { type: "CHECK_IN", time: "2025-01-15T07:00:00", _id: "log-2a" },
      { type: "CHECK_OUT", time: "2025-01-15T11:00:00", _id: "log-2b" },
      { type: "CHECK_IN", time: "2025-01-15T11:30:00", _id: "log-2c" },
      { type: "CHECK_OUT", time: "2025-01-15T15:00:00", _id: "log-2d" },
    ],
    onPremiseTime: "8h 00m",
    createdAt: "2025-01-15T16:00:00",
    updatedAt: "2025-01-15T16:00:00",
  },
  {
    id: "3",
    orgId: "ORG-001",
    userId: "EMP-003",
    userName: "Mike Wilson",
    department: { id: "DEP-003", name: "HR" },
    shiftId: { id: "SHIFT-001", name: "Morning Shift" },
    expectedCheckIn: "09:00",
    expectedCheckOut: "17:00",
    checkInTime: "2025-01-15T09:15:00",
    checkOutTime: "2025-01-15T17:45:00",
    status: "LATE",
    location: "Main Entrance",
    checkInsAndOuts: [
      { type: "CHECK_IN", time: "2025-01-15T09:15:00", _id: "log-3a" },
      { type: "CHECK_OUT", time: "2025-01-15T13:00:00", _id: "log-3b" },
      { type: "CHECK_IN", time: "2025-01-15T13:45:00", _id: "log-3c" },
      { type: "CHECK_OUT", time: "2025-01-15T17:45:00", _id: "log-3d" },
    ],
    onPremiseTime: "8h 30m",
    createdAt: "2025-01-15T18:30:00",
    updatedAt: "2025-01-15T18:30:00",
  },
];

export const mockLogsRecords = [
  {
    id: '1',
    userId: 'EMP-001',
    userName: 'John Smith',
    department: 'Engineering',
    date: '2024-01-15',
    type: 'Check In',
    time:"11:45",
    location: 'Main Entrance',
  },
  {
    id: '2',
    userId: 'EMP-002',
    userName: 'Sarah Johnson',
    department: 'Security',
  
   date: '2024-01-15',
    type: 'Check In',
    time:"11:45",
    location: 'Main Entrance',
  },
  {
    id: '3',
    userId: 'EMP-003',
    userName: 'Mike Wilson',
    department: 'HR',
 date: '2024-01-15',
    type: 'Check In',
    time:"11:45",
    location: 'Main Entrance',
  },
];

export const mockViolations: ComplianceViolation[] = [
  {
    id: 'VIO-001',
    type: 'ppe',
    description: 'Employee not wearing required safety helmet',
    location: 'Manufacturing Floor - Zone A',
    cameraId: 'CAM-005',
    employeeId: 'EMP-123',
    employeeName: 'John Worker',
    severity: 'high',
    status: 'detected',
    timestamp: '2024-01-15 14:30:25'
  },
  {
    id: 'VIO-002',
    type: 'access',
    description: 'Unauthorized access attempt to restricted area',
    location: 'Server Room - Building B',
    cameraId: 'CAM-002',
    severity: 'critical',
    status: 'reviewing',
    timestamp: '2024-01-15 13:45:12'
  }
];

export const mockCameraFeeds: CameraFeed[] = [
  {
    id: 'CAM-001',
    name: 'Main Entrance - East',
    location: 'Building A - Level 1',
    status: 'live',
    alerts: [
      { type: 'Motion Detection', severity: 'low', timestamp: '2 min ago' }
    ],
    thumbnail: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=400&h=300&fit=crop'
  },
  {
    id: 'CAM-003',
    name: 'Parking Lot - North',
    location: 'External - North Side',
    status: 'live',
    alerts: [
      { type: 'Unauthorized Vehicle', severity: 'high', timestamp: '5 min ago' },
      { type: 'Motion Detection', severity: 'low', timestamp: '8 min ago' }
    ],
    thumbnail: 'https://images.unsplash.com/photo-1506521781263-d8422e82f27a?w=400&h=300&fit=crop'
  }
];

export const mockDepartmentSummary = [
  {
    department: 'Engineering',
    totalEmployees: 45,
    present: 42,
    absent: 3,
    late: 2,
    attendanceRate: 93.3
  },
  {
    department: 'Manufacturing',
    totalEmployees: 120,
    present: 115,
    absent: 5,
    late: 8,
    attendanceRate: 95.8
  },
  {
    department: 'Security',
    totalEmployees: 25,
    present: 24,
    absent: 1,
    late: 1,
    attendanceRate: 96.0
  }
];

export const SAMPLE_INCIDENT= [
  
 {
  "incidentId": "INC-2025-0001",
  "status": "Active",
  "currentStage": "Closure & Review",
  "creationDetails": {
    "reportedBy": {
      "userId": "user123",
      "name": "Agent",
      "email": "alice@company.com"
    },
    "reportedOn": "2025-09-13T10:15:00Z",
    "title": "Network outage in Building A",
    "description": "No internet connectivity on floor 3 since morning.",
    "location": "Building A, Floor 3",
    "category": {
      "id": "cat001",
      "name": "Network",
      "department": {
        "id": "dep001",
        "name": "IT",
        "hod": {
          "userId": "user567",
          "name": "David Smith",
          "email": "david@company.com"
        }
      }
    },
    "camera": {
      "id": "cam001",
      "name": "Lobby Camera 1",
      "location": "Building A, Lobby"
    },
    "imediateAction": "Restarted the main router, no effect.",
    "witness": "John Doe, Jane Roe",
    "priority": "High",
    "attachments": [
      {
        "fileName": "incident_screenshot.png",
        "fileType": "image/png",
        "url": "https://storage.company.com/incidents/INC-2025-0001/screenshot.png"
      }
    ],
    "notes": "Impacts ~50 users on 3rd floor."
  },
  "lifecycleStages": [
    {
      "stage": "Assignment & Acknowledgement",
      "status": "completed",
      "startedOn": "2025-09-13T10:20:00Z",
      "completedOn": "2025-09-13T11:00:00Z",
      "fields": {
        "assignedTo": {
          "teamId": "team-network",
          "teamName": "Network Team"
        },
        "acknowledgedBy": {
          "userId": "eng001",
          "name": "Michael Lee"
        },
        "acknowledgementTimestamp": "2025-09-13T11:00:00Z",
        "comments": "Incident acknowledged, engineer dispatched."
      }
    },
    {
      "stage": "Investigation & Diagnosis",
      "status": "completed",
      "startedOn": "2025-09-13T11:10:00Z",
      "fields": {
        "investigatedBy": {
          "userId": "eng001",
          "name": "Michael Lee"
        },
        "rootCause": "Faulty network switch on floor 3.",
        "evidence": [
          "https://vis-ai-evidences.s3.ap-south-1.amazonaws.com/2025/09/22/d8f6f19d-43d8-4d43-adb8-e172ba4f3d94.mp4",
          "https://vis-ai-evidences.s3.ap-south-1.amazonaws.com/2025/09/22/69aaadb3-af39-4a33-ac3d-28ed49053558.mp4"
        ],
        "diagnosisNotes": "Confirmed hardware issue, replacement required."
      }
    },
    {
      "stage": "Resolution & Recovery",
      "status": "completed",
      "startedOn": "2025-09-13T12:00:00Z",
      "completedOn": "2025-09-13T13:30:00Z",
      "fields": {
        "resolvedBy": {
          "userId": "eng002",
          "name": "Sophia Brown"
        },
        "resolutionSummary": "Replaced faulty network switch on 3rd floor. Reconfigured VLAN and restored connectivity.",
        "resolutionTimestamp": "2025-09-16T10:33",
        "resolutionType": "Permanent Fix",
        "documents": [
          {
            "fileName": "replacement_report.pdf",
            "fileType": "application/pdf",
            "url": "https://storage.company.com/incidents/INC-2025-0001/replacement_report.pdf"
          },
          {
            "fileName": "new_switch_config.txt",
            "fileType": "text/plain",
            "url": "https://storage.company.com/incidents/INC-2025-0001/new_switch_config.txt"
          }
        ],
        "verificationStatus": "Success",
        "verificationNotes": "All users on floor 3 confirmed internet access restored."
      }
    },
    {
      "stage": "Closure & Review",
      "status": "in-progress",
      "startedOn": "2025-09-13T13:40:00Z",
      "completedOn": "2025-09-13T14:00:00Z",
      "fields": {
        "closedBy": {
          "userId": "user567",
          "name": "David Smith",
          "role": "Head of IT"
        },
        "closureTimestamp": "2025-09-13T14:00:00Z",
        "closureComments": "Incident resolved permanently, no further actions required.",
        "approvedByHOD": true,
        "approvalTimestamp": "2025-09-13T14:00:00Z",
        "lessonsLearned": "Critical network devices should have monitoring alerts enabled for early failure detection.",
        "preventiveActions": [
          "Install proactive monitoring for all network switches.",
          "Maintain spare switches in stock for faster replacement.",
          "Schedule quarterly hardware health checks."
        ]
      }
    }
  ],
  "escalationMatrix": [
    {
      "level": 1,
      "role": "Team Lead",
      "user": {
        "userId": "lead001",
        "name": "Samantha Green",
        "email": "samantha@company.com"
      },
      "responseTimeHours": 4
    },
    {
      "level": 2,
      "role": "Department HOD",
      "user": {
        "userId": "user567",
        "name": "David Smith",
        "email": "david@company.com"
      },
      "responseTimeHours": 8
    },
    {
      "level": 3,
      "role": "CTO",
      "user": {
        "userId": "user999",
        "name": "Laura White",
        "email": "laura@company.com"
      },
      "responseTimeHours": 12
    }
  ],
  "auditTrail": [
    {
      "action": "Incident Created",
      "performedBy": "user123",
      "timestamp": "2025-09-13T10:15:00Z"
    },
    {
      "action": "Assigned to Network Team",
      "performedBy": "system",
      "timestamp": "2025-09-13T10:20:00Z"
    },
    {
      "action": "Acknowledged by Michael Lee",
      "performedBy": "eng001",
      "timestamp": "2025-09-13T11:00:00Z"
    }
  ],
  "comments": [
    {
      "commentId": "cmt001",
      "user": {
        "userId": "user123",
        "name": "Alice Johnson"
      },
      "comment": "Please fix this urgently.",
      "timestamp": "2025-09-13T10:18:00Z"
    },
    {
      "commentId": "cmt002",
      "user": {
        "userId": "eng001",
        "name": "Michael Lee"
      },
      "comment": "On-site, checking switch.",
      "timestamp": "2025-09-13T11:15:00Z"
    }
  ],
  "updatedAt": "2025-09-13T10:15:00Z"
},
    {
      "incidentId": "INC-2025-0002",
      "status": "Resolved",
      "currentStage": "Resolution & Recovery",
      "creationDetails": {
        "reportedBy": {
          "userId": "Main Entrance - East Camera",
          "name": "Agent",
          "email": "brian@company.com"
        },
        "reportedOn": "2025-09-15T08:30:00Z",
        "title": "CCTV feed down in Parking Lot",
        "description": "Parking lot cameras not streaming to monitoring center.",
        "location": "Building B, Parking Lot",
        "category": {
          "id": "cat002",
          "name": "Surveillance",
          "department": {
            "id": "dep002",
            "name": "Security",
            "hod": {
              "userId": "user789",
              "name": "Evelyn Clark",
              "email": "evelyn@company.com"
            }
          }
        },
        "camera": {
          "id": "cam045",
          "name": "Parking Lot Cam",
          "location": "Building B, Entrance"
        },
        "imediateAction": "Rebooted NVR system.",
        "witness": "Security Guard",
        "priority": "Medium",
        "attachments": [],
        "notes": "Area still monitored by guards during downtime."
      },
      "lifecycleStages": [
        {
          "stage": "Assignment & Acknowledgement",
          "status": "completed",
          "startedOn": "2025-09-15T08:40:00Z",
          "completedOn": "2025-09-15T09:00:00Z",
          "fields": {
            "assignedTo": {
              "teamId": "team-security",
              "teamName": "Security Ops"
            },
            "acknowledgedBy": {
              "userId": "eng010",
              "name": "Raj Kumar"
            },
            "acknowledgementTimestamp": "2025-09-15T09:00:00Z",
            "comments": "Acknowledged by Security Ops."
          }
        },
        {
          "stage": "Resolution & Recovery",
          "status": "completed",
          "startedOn": "2025-09-15T09:10:00Z",
          "completedOn": "2025-09-15T09:45:00Z",
          "fields": {
            "resolvedBy": {
              "userId": "eng010",
              "name": "Raj Kumar"
            },
            "resolutionSummary": "Replaced faulty video encoder card. Feed restored.",
            "resolutionTimestamp": "2025-09-15T09:45:00Z",
            "resolutionType": "Permanent Fix",
            "verificationStatus": "Success"
          }
        }
      ],
      "escalationMatrix": [],
      "auditTrail": [
        {
          "action": "Incident Created",
          "performedBy": "user234",
          "timestamp": "2025-09-15T08:30:00Z"
        }
      ],
      "comments": [],
      "updatedAt": "2025-09-15T09:50:00Z"
    },
    {
      "incidentId": "INC-2025-0003",
      "status": "Active",
      "currentStage": "Assignment & Acknowledgement",
      "creationDetails": {
        "reportedBy": {
          "userId": "user321",
          "name": "Agent",
          "email": "chris@company.com"
        },
        "reportedOn": "2025-09-16T12:00:00Z",
        "title": "Unauthorized access attempt detected",
        "description": "Multiple failed login attempts detected on server 12.",
        "location": "Data Center Rack 5",
        "category": {
          "id": "cat003",
          "name": "Cybersecurity",
          "department": {
            "id": "dep003",
            "name": "IT Security",
            "hod": {
              "userId": "user654",
              "name": "Olivia Adams",
              "email": "olivia@company.com"
            }
          }
        },
        "imediateAction": "Firewall temporarily blocked source IP.",
        "witness": "System Monitoring Logs",
        "priority": "Critical",
        "attachments": [],
        "notes": "Might be external attack."
      },
      "lifecycleStages": [
        {
          "stage": "Assignment & Acknowledgement",
          "status": "in-progress",
          "startedOn": "2025-09-16T12:05:00Z",
          "fields": {
            "assignedTo": {
              "teamId": "team-security",
              "teamName": "Cybersecurity Team"
            }
          }
        }
      ],
      "escalationMatrix": [],
      "auditTrail": [
        {
          "action": "Incident Created",
          "performedBy": "user321",
          "timestamp": "2025-09-16T12:00:00Z"
        }
      ],
      "comments": [
        {
          "commentId": "cmt003",
          "user": {
            "userId": "user321",
            "name": "Chris Evans"
          },
          "comment": "Potential brute force attack.",
          "timestamp": "2025-09-16T12:03:00Z"
        }
      ],
      "updatedAt": "2025-09-16T12:05:00Z"
    },
    {
      "incidentId": "INC-2025-0004",
      "status": "Closed",
      "currentStage": "Closure & Review",
      "creationDetails": {
        "reportedBy": {
          "userId": "user789",
          "name": "Agent",
          "email": "evelyn@company.com"
        },
        "reportedOn": "2025-09-10T15:20:00Z",
        "title": "Power outage in Server Room",
        "description": "UPS failure caused server shutdown.",
        "location": "Server Room - Building A",
        "category": {
          "id": "cat004",
          "name": "Electrical",
          "department": {
            "id": "dep004",
            "name": "Facilities",
            "hod": {
              "userId": "user333",
              "name": "Mark Robinson",
              "email": "mark@company.com"
            }
          }
        },
        "imediateAction": "Started backup generator.",
        "priority": "High",
        "attachments": [],
        "notes": "System recovered after UPS replacement."
      },
      "lifecycleStages": [
        {
          "stage": "Resolution & Recovery",
          "status": "completed",
          "startedOn": "2025-09-10T15:30:00Z",
          "completedOn": "2025-09-10T17:00:00Z",
          "fields": {
            "resolvedBy": {
              "userId": "eng200",
              "name": "Liam Patel"
            },
            "resolutionSummary": "Replaced faulty UPS unit.",
            "resolutionTimestamp": "2025-09-10T17:00:00Z",
            "resolutionType": "Permanent Fix"
          }
        },
        {
          "stage": "Closure & Review",
          "status": "completed",
          "startedOn": "2025-09-10T17:10:00Z",
          "completedOn": "2025-09-10T17:30:00Z",
          "fields": {
            "closedBy": {
              "userId": "user333",
              "name": "Mark Robinson",
              "role": "Facilities Head"
            },
            "closureTimestamp": "2025-09-10T17:30:00Z",
            "closureComments": "UPS replaced successfully."
          }
        }
      ],
      "auditTrail": [],
      "comments": [],
      "updatedAt": "2025-09-10T17:35:00Z"
    },
    {
      "incidentId": "INC-2025-0005",
      "status": "Active",
      "currentStage": "Investigation & Diagnosis",
      "creationDetails": {
        "reportedBy": {
          "userId": "user456",
          "name": "Agent",
          "email": "daniel@company.com"
        },
        "reportedOn": "2025-09-18T09:00:00Z",
        "title": "Elevator malfunction",
        "description": "Elevator stuck between floors 2 and 3.",
        "location": "Building C, Elevator 2",
        "category": {
          "id": "cat005",
          "name": "Mechanical",
          "department": {
            "id": "dep005",
            "name": "Facilities",
            "hod": {
              "userId": "user999",
              "name": "Laura White",
              "email": "laura@company.com"
            }
          }
        },
        "imediateAction": "Informed maintenance team, rescued passengers.",
        "priority": "High",
        "attachments": [],
        "notes": "Elevator under inspection."
      },
      "lifecycleStages": [
        {
          "stage": "Investigation & Diagnosis",
          "status": "in-progress",
          "startedOn": "2025-09-18T09:10:00Z",
          "fields": {
            "investigatedBy": {
              "userId": "eng300",
              "name": "Priya Singh"
            },
            "diagnosisNotes": "Checking motor and pulley system."
          }
        }
      ],
      "auditTrail": [],
      "comments": [],
      "updatedAt": "2025-09-18T09:15:00Z"
    },
    {
      "incidentId": "INC-2025-0006",
      "status": "Active",
      "currentStage": "Assignment & Acknowledgement",
      "creationDetails": {
        "reportedBy": {
          "userId": "user678",
          "name": "Agent",
          "email": "sophia@company.com"
        },
        "reportedOn": "2025-09-20T14:45:00Z",
        "title": "Water leakage in Cafeteria",
        "description": "Ceiling leakage near seating area.",
        "location": "Building D, Cafeteria",
        "category": {
          "id": "cat006",
          "name": "Plumbing",
          "department": {
            "id": "dep006",
            "name": "Facilities",
            "hod": {
              "userId": "user444",
              "name": "James Scott",
              "email": "james@company.com"
            }
          }
        },
        "imediateAction": "Area cordoned off.",
        "priority": "Medium",
        "attachments": [],
        "notes": "Leak might worsen if not fixed soon."
      },
      "lifecycleStages": [
        {
          "stage": "Assignment & Acknowledgement",
          "status": "in-progress",
          "startedOn": "2025-09-20T14:50:00Z",
          "fields": {
            "assignedTo": {
              "teamId": "team-maintenance",
              "teamName": "Maintenance Crew"
            }
          }
        }
      ],
      "auditTrail": [],
      "comments": [],
      "updatedAt": "2025-09-20T14:50:00Z"
    }
  ]