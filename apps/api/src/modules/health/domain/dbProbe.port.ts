/** Asks whether the database is reachable right now. */
export interface DbProbePort {
  isConnected(): boolean;
}
