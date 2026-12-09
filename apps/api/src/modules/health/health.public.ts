/** The only thing another module may import from `health/`. */
export interface HealthPublicContract {
  databaseIsUp(): boolean;
}
