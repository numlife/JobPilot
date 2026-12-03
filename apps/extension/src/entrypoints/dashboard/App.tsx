import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { CapturePage } from '@/ui/features/capture/CapturePage';
import { AppShell } from '@/ui/components/AppShell';
import { ProfilePage } from '@/ui/features/profile/ProfilePage';
import { SecurityGate } from '@/ui/features/profile/SecurityGate';
import { OverviewPage } from '@/ui/features/overview/OverviewPage';
import { MatchPage } from '@/ui/features/match/MatchPage';
import { FillPage } from '@/ui/features/fill/FillPage';
import { GeneratePage } from '@/ui/features/generate/GeneratePage';
import { HistoryPage } from '@/ui/features/history/HistoryPage';
import { ResumePage } from '@/ui/features/resume/ResumePage';
import { FieldScanPage } from '@/ui/features/scan/FieldScanPage';
import { SettingsPage } from '@/ui/features/settings/SettingsPage';

export function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<AppShell />}>
          <Route index element={<OverviewPage />} />
          <Route
            path="profile"
            element={
              <SecurityGate>{(security) => <ProfilePage security={security} />}</SecurityGate>
            }
          />
          <Route path="capture" element={<SecurityGate>{() => <CapturePage />}</SecurityGate>} />
          <Route path="resume" element={<ResumePage />} />
          <Route path="match" element={<MatchPage />} />
          <Route path="scan" element={<FieldScanPage />} />
          <Route path="fill" element={<FillPage />} />
          <Route path="generate" element={<GeneratePage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
