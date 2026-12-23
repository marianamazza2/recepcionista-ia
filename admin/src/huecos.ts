// =============================================================================
// Los huecos libres de una persona en un día (portal nuevo · N.7; PC-27)
// =============================================================================
// Aparte de Agenda.tsx para poder probarlo sin React
// (tests/agenda-huecos.test.ts). Es solo para dibujar dónde se puede pinchar:
// si la cita cabe de verdad (margen, festivos, solapes) lo decide la base.
// =============================================================================

export function minutos(h: string): number {
  return Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
}
export function hhmm(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

/** Lo libre de media hora o más, desde `ahora` (redondeado al siguiente cuarto; 0 = el día entero). */
export function huecosLibres(tramos: { desde: string; hasta: string }[], citas: { horaInicio: string; horaFin: string }[], ahora: number): { desde: number; hasta: number }[] {
  const minimo = Math.ceil(ahora / 15) * 15;
  const ocupadas = citas.map((c) => [minutos(c.horaInicio), minutos(c.horaFin)] as const).sort((a, b) => a[0] - b[0]);
  return tramos.flatMap((t) => {
    const out: { desde: number; hasta: number }[] = [];
    let a = minutos(t.desde);
    const fin = minutos(t.hasta);
    for (const [x, y] of [...ocupadas, [fin, fin] as const]) {
      const desde = Math.max(a, minimo);
      const hasta = Math.min(x, fin);
      if (hasta - desde >= 30) out.push({ desde, hasta });
      a = Math.max(a, y);
    }
    return out;
  });
}
