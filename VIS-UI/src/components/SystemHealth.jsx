import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import {
  Activity,
  Server,
  Wifi,
  HardDrive,
  Cpu,
  Monitor,
  AlertTriangle,
  CheckCircle,
  Clock,
  TrendingUp,
  TrendingDown,
  RefreshCw
} from 'lucide-react';
import { getStatusColor, getStatusIcon } from '../utils/statusUtils';

export function SystemHealth({ userRole }) {
  const [timeRange, setTimeRange] = useState('24h');
  const [refreshing, setRefreshing] = useState(false);

  const systemMetrics = [
    {
      name: 'Overall System Health',
      value: '98.5%',
      status: 'healthy',
      trend: 'stable',
      icon: Activity
    },
    {
      name: 'Camera Network',
      value: '47/52 Online',
      status: 'warning',
      trend: 'down',
      icon: Monitor
    },
    {
      name: 'Server Performance',
      value: '94.2%',
      status: 'healthy',
      trend: 'up',
      icon: Server
    },
    {
      name: 'Storage Capacity',
      value: '72% Used',
      status: 'warning',
      trend: 'up',
      icon: HardDrive
    }
  ];

  const serverStatuses = [
    {
      id: 'SRV-001',
      name: 'Main Processing Server',
      location: 'Data Center A',
      status: 'online',
      cpu: 45,
      memory: 68,
      storage: 72,
      uptime: '45 days, 12 hours'
    },
    {
      id: 'SRV-002',
      name: 'Backup Server',
      location: 'Data Center B',
      status: 'online',
      cpu: 23,
      memory: 34,
      storage: 45,
      uptime: '45 days, 12 hours'
    },
    {
      id: 'SRV-003',
      name: 'AI Processing Unit',
      location: 'Data Center A',
      status: 'maintenance',
      cpu: 0,
      memory: 0,
      storage: 89,
      uptime: 'Offline for maintenance'
    }
  ];

  const alerts = [
    {
      id: '1',
      type: 'Storage Warning',
      message: 'Storage capacity approaching limit on SRV-003',
      severity: 'warning',
      timestamp: '2 hours ago'
    },
    {
      id: '2',
      type: 'Network Issue',
      message: '5 cameras offline in Building B',
      severity: 'critical',
      timestamp: '3 hours ago'
    }
  ];

  const handleRefresh = async () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 2000);
  };

  const getMetricStatusColor = (status) => {
    switch (status) {
      case 'healthy': return 'text-green-600';
      case 'warning': return 'text-yellow-600';
      case 'critical': return 'text-red-600';
      default: return 'text-gray-600';
    }
  };

  const getTrendIcon = (trend) => {
    switch (trend) {
      case 'up': return TrendingUp;
      case 'down': return TrendingDown;
      default: return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl text-gray-900 mb-2">System Health</h1>
          <p className="text-gray-600">Monitor infrastructure performance and system status</p>
        </div>
        <div className="flex gap-2">
          <Select value={timeRange} onValueChange={setTimeRange}>
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1h">Last Hour</SelectItem>
              <SelectItem value="24h">Last 24 Hours</SelectItem>
              <SelectItem value="7d">Last 7 Days</SelectItem>
              <SelectItem value="30d">Last 30 Days</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={handleRefresh} disabled={refreshing}>
            <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* System Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {systemMetrics.map((metric, index) => {
          const Icon = metric.icon;
          const TrendIcon = getTrendIcon(metric.trend);
          
          return (
            <Card key={index}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <Icon className={`h-5 w-5 ${getMetricStatusColor(metric.status)}`} />
                  {TrendIcon && <TrendIcon className="h-4 w-4 text-gray-400" />}
                </div>
                <div>
                  <p className="text-sm text-gray-600">{metric.name}</p>
                  <p className="text-xl text-gray-900">{metric.value}</p>
                  <Badge className={getStatusColor(metric.status === 'healthy' ? 'online' : metric.status === 'warning' ? 'maintenance' : 'offline')}>
                    {metric.status}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Server Status */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Server className="h-5 w-5" />
              Server Status
            </CardTitle>
            <CardDescription>Real-time server performance metrics</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {serverStatuses.map((server) => {
                const StatusIcon = getStatusIcon(server.status, 'camera');
                
                return (
                  <div key={server.id} className="p-4 border border-gray-200 rounded-lg">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <StatusIcon className="h-4 w-4" />
                        <div>
                          <h4 className="text-sm">{server.name}</h4>
                          <p className="text-xs text-gray-500">{server.location}</p>
                        </div>
                      </div>
                      <Badge className={getStatusColor(server.status)}>
                        {server.status}
                      </Badge>
                    </div>
                    
                    {server.status === 'online' && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span>CPU Usage</span>
                          <span>{server.cpu}%</span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-1.5">
                          <div 
                            className={`h-1.5 rounded-full ${server.cpu > 80 ? 'bg-red-500' : server.cpu > 60 ? 'bg-yellow-500' : 'bg-green-500'}`}
                            style={{ width: `${server.cpu}%` }}
                          />
                        </div>
                        
                        <div className="flex items-center justify-between text-xs">
                          <span>Memory</span>
                          <span>{server.memory}%</span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-1.5">
                          <div 
                            className={`h-1.5 rounded-full ${server.memory > 80 ? 'bg-red-500' : server.memory > 60 ? 'bg-yellow-500' : 'bg-green-500'}`}
                            style={{ width: `${server.memory}%` }}
                          />
                        </div>
                        
                        <p className="text-xs text-gray-500 mt-2">Uptime: {server.uptime}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* System Alerts */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              System Alerts
            </CardTitle>
            <CardDescription>Recent system notifications and warnings</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {alerts.map((alert) => (
                <div key={alert.id} className="flex items-start gap-3 p-3 border border-gray-200 rounded-lg">
                  <AlertTriangle className={`h-4 w-4 mt-1 ${alert.severity === 'critical' ? 'text-red-500' : 'text-yellow-500'}`} />
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <h4 className="text-sm">{alert.type}</h4>
                      <Badge className={alert.severity === 'critical' ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'}>
                        {alert.severity}
                      </Badge>
                    </div>
                    <p className="text-sm text-gray-600">{alert.message}</p>
                    <p className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {alert.timestamp}
                    </p>
                  </div>
                </div>
              ))}
              
              <Button variant="outline" className="w-full">
                View All Alerts
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}