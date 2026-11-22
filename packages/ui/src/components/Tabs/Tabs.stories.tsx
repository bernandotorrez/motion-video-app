import { Tab, TabList, TabPanel, Tabs } from './Tabs';

export default { title: 'Tabs' };

const Demo = ({ variant }: { variant: 'line' | 'segmented' }) => (
  <Tabs variant={variant}>
    <TabList aria-label={`Panel ${variant}`}>
      <Tab id="look">Look</Tab>
      <Tab id="ambient">Ambient</Tab>
      <Tab id="audio" isDisabled>Audio</Tab>
    </TabList>
    <TabPanel id="look">Atur grain, vignette, dan grade warna.</TabPanel>
    <TabPanel id="ambient">Pilih partikel dan gerak latar.</TabPanel>
    <TabPanel id="audio">Tidak tersedia.</TabPanel>
  </Tabs>
);
export const Garis = () => <Demo variant="line" />;
export const Segmented = () => <Demo variant="segmented" />;
