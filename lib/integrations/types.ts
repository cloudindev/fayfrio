/** Datos de un chofer en un día, tal como salen de OptimoRoute (ya derivados). */
export interface OptimoDriverDay {
  /** driverSerial o driverExternalId: se mapea con Driver.optimorouteDriverId. */
  driverKey: string;
  driverName: string | null;
  /** vehicleRegistration o vehicleLabel: se mapea con Truck.optimorouteVehicleId o la matrícula. */
  vehicleKey: string | null;
  deliveries: number;
  pendingDeliveries: number;
  pendingReasons: string | null;
  /** Minutos desde las 00:00 de Madrid del día (pueden pasar de 1440). */
  plannedEndMinutes: number | null;
  actualEndMinutes: number | null;
}

export interface SesameEmployeeDay {
  employeeId: string;
  secondsWorked: number;
  secondsToWork: number;
}

export interface SesameEmployee {
  id: string;
  name: string;
  email: string | null;
  code: string | null;
}

export interface OptimoRouteClient {
  getDay(date: string, opts: { serviceMinutes: number }): Promise<OptimoDriverDay[]>;
  ping(): Promise<void>;
}

export interface SesameClient {
  getWorkedHours(date: string, employeeIds: string[]): Promise<SesameEmployeeDay[]>;
  listEmployees(): Promise<SesameEmployee[]>;
  ping(): Promise<void>;
}
