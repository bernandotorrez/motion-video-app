import { ToggleButton, ToggleGroup } from './ToggleGroup';

export default { title: 'ToggleGroup' };

export const Rasio = () => (
  <ToggleGroup aria-label="Rasio video" selectionMode="single" defaultSelectedKeys={['9:16']}>
    <ToggleButton id="16:9">16:9</ToggleButton>
    <ToggleButton id="9:16">9:16</ToggleButton>
    <ToggleButton id="1:1">1:1</ToggleButton>
    <ToggleButton id="4:5">4:5</ToggleButton>
  </ToggleGroup>
);
export const Jamak = () => (
  <ToggleGroup aria-label="Gaya teks" selectionMode="multiple" defaultSelectedKeys={['tebal']}>
    <ToggleButton id="tebal">Tebal</ToggleButton>
    <ToggleButton id="miring">Miring</ToggleButton>
    <ToggleButton id="garis">Garis bawah</ToggleButton>
  </ToggleGroup>
);
