const fs = require('fs');

function replaceInFile(path, search, replace) {
  if (!fs.existsSync(path)) return;
  let content = fs.readFileSync(path, 'utf8');
  content = content.replace(search, replace);
  fs.writeFileSync(path, content);
}

replaceInFile('src/components/AuditReport/AuditReportView.tsx', /FileCode2,\s*Cpu,\s*Zap,\s*Layers,\s*Server\s*,?\s*/g, '');
replaceInFile('src/components/ErrorBoundary/ErrorBoundary.tsx', /import React(, { Component, ErrorInfo, ReactNode })? from 'react';/, "import { Component, ErrorInfo, ReactNode } from 'react';");
replaceInFile('src/components/EventClips/EventClips.tsx', /Filter,\s*/g, '');
replaceInFile('src/components/EventClips/EventClips.tsx', /Share2,\s*/g, '');
replaceInFile('src/components/ExportModal/ExportModal.tsx', /Share2,\s*/g, '');
replaceInFile('src/components/Navbar/Navbar.tsx', /Sparkles,\s*/g, '');
replaceInFile('src/components/Navbar/Navbar.tsx', /CloudCheck/g, 'Cloud');
replaceInFile('src/components/PlayerComparison/PlayerComparisonModal.tsx', /Activity,\s*Zap,\s*Flame,\s*Shield,\s*Target\s*,?\s*/g, '');
replaceInFile('src/components/PlayerRoster/PlayerRoster.tsx', /Award,\s*/g, '');
replaceInFile('src/components/StatsDashboard/StatsDashboard.tsx', /import \{[^}]+\}\s*from 'lucide-react';\n/, '');
replaceInFile('src/components/StatsDashboard/StatsDashboard.tsx', /,\s*higherIsBetter\s*=\s*true/g, '');
replaceInFile('src/components/TacticalAiAssistant/TacticalAiAssistant.tsx', /TrendingUp,\s*Award,\s*Zap\s*,?\s*/g, '');
replaceInFile('src/components/TacticalAiAssistant/TacticalAiAssistant.tsx', /\(\{\s*match\s*\}\)/, '()');
replaceInFile('src/components/Timeline/Timeline.tsx', /Bookmark\s*,?\s*/g, '');
replaceInFile('src/components/VideoUploader/VideoUploader.tsx', /CheckCircle2,\s*Sparkles\s*,?\s*/g, '');
replaceInFile('src/db/offlineDb.ts', /p\.teamId === teamId/g, 'p.team === teamId');
replaceInFile('src/engine/eventDetector.ts', /prev: MatchFrame,\s*curr: MatchFrame,\s*next: MatchFrame\s*\):\s*MatchEvent \| null/g, '_prev: MatchFrame, curr: MatchFrame, next: MatchFrame): MatchEvent | null');
replaceInFile('src/engine/eventDetector.ts', /primaryPlayerId: shooter\?\.id,/g, 'primaryPlayerId: shooter?.id || "",');
replaceInFile('src/engine/trackingEngine.ts', /PlayerTrackFrame,\s*TeamId\s*,?\s*/g, '');
replaceInFile('src/engine/videoExporterEngine.ts', /const title = event\?\.title \|\| 'Clip Destacado';\n/g, '');
replaceInFile('tests/offlineDb.test.ts', /import \{ HomographyEngine \} from '\.\.\/src\/engine\/homographyEngine';\n/, '');
replaceInFile('tests/offlineDb.test.ts', /import \{ EventDetector \} from '\.\.\/src\/engine\/eventDetector';\n/, '');

console.log('Fixes applied.');
