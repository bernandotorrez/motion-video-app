// Build "light" lottie-web (renderer SVG saja, tanpa expressions) tidak membawa tipe sendiri.
declare module 'lottie-web/build/player/lottie_light' {
  import lottie from 'lottie-web';
  export default lottie;
}
