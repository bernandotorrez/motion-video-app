import { LobbyBackdrop } from './LobbyBackdrop';

export default { title: 'LobbyBackdrop' };

export const LangitLobi = () => (
  <div className="relative isolate h-56 w-full overflow-hidden rounded-lg border-2 border-ui-line bg-ui-canvas p-6">
    <LobbyBackdrop />
    <p className="text-body font-semibold text-ui-ink">Layar lobi dengan bintang statis dan ombak lembut</p>
  </div>
);
