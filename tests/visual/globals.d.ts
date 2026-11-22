export {};
declare global {
  interface Window {
    __gerakReady?: boolean;
    __gerakCaseIds?: string[];
    __gerakWarnings?: string[];
  }
}
