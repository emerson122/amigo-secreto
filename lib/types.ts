export interface Participante {
  id: string;
  nombre: string;
  grupo?: string;
  contacto?: string;
}

export interface AsignacionForzada {
  dadorId: string;
  receptorId: string;
}

export interface Resultado {
  dadorId: string;
  dadorNombre: string;
  dadorGrupo?: string;
  receptorId: string;
  receptorNombre: string;
  token: string;
  linkCliente: string;
  abierto: boolean;
  ultimoAcceso?: string;
  ultimaIp?: string;
}

export interface ConfigJuego {
  titulo: string;
  mensaje?: string;
  presupuesto?: string;
  fechaEvento?: string;
  usarGrupos: boolean;
  grupos: string[]; // group names defined by admin
}

export interface EstadoJuego {
  administrador?: string;
  espacio?: string;
  sorteoId?: string;
  config: ConfigJuego;
  participantes: Participante[];
  asignacionesForzadas: AsignacionForzada[];
  resultados: Resultado[];
  creado: string;
}

export interface PayloadCliente {
  espacio?: string;
  sorteoId?: string;
  totalParticipantes?: number;
  dadorNombre: string;
  receptorNombre: string;
  titulo: string;
  mensaje?: string;
  presupuesto?: string;
  fechaEvento?: string;
  dadorId: string;
}

export interface EventoAcceso {
  participanteNombre: string;
  ip: string;
  userAgent: string;
  timestamp: string;
  dadorId: string;
  totalParticipantes: number;
  totalAbiertos: number;
}
