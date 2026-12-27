import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './features/dashboard/Dashboard';
import ModelAnalytics from './features/analytics/ModelAnalytics';
import DatasetAnalytics from './features/analytics/DatasetAnalytics';
import SessionLogs from './features/session-logs/SessionLogs';
import Settings from './features/settings/Settings';

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="analytics" element={<Navigate to="/analytics/models" replace />} />
          <Route path="analytics/models" element={<ModelAnalytics />} />
          <Route path="analytics/dataset" element={<DatasetAnalytics />} />
          <Route path="session-logs" element={<SessionLogs />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
    </Router>
  );
}

export default App;
