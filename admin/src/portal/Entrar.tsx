// =============================================================================
// Entrar, crear la cuenta con el enlace y recuperar la contraseña (PC-02, PC-11, PC-33 a PC-35)
// =============================================================================
// Tres pantallas y ninguna más: no hay registro abierto. El enlace de
// invitación es la única puerta; a partir de la segunda vez se entra con email
// y contraseña.
//
//   · La primera vez (PC-35): el email lo puso Mariana, sale escrito y no se
//     cambia; el código que llega a ese correo confirma que es suyo.
//   · La contraseña olvidada (PC-34): el email, el código que le llega y la
//     contraseña nueva. Nunca se dice si ese email tiene cuenta.
//   · `Recepcion` es el marco de todas (PC-33): lo negro con el logo, la firma y
//     la mascota asomada a la izquierda (arriba en el móvil y la tableta) y el
//     formulario al lado. Al abrir la página, la mascota sube y suena, una vez.
//   · El formulario usa la escala del portal y nada más: el título, 16 px para
//     leer y escribir, y 14 px para etiquetas, ayudas y enlaces; pesos 400 y 500
//     y dos tonos, negro y suave.
//
// Lo lee el cliente: español de España, de tú.
// =============================================================================

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';

import { abrirInvitacion, cambiarPassword, crearCuenta, entrar, ErrorApi, pedirRecuperar, sesionCaducada } from './api';
import { Aviso, Icono, Logo, Mascota, useAccion } from '../ui';

const CAMPO = 'campo !min-h-12 !px-3.5';
const BOTON = 'tq-boton !min-h-13 w-full !text-base';
const ENLACE = 'inline-flex min-h-11 cursor-pointer items-center text-sm font-medium underline decoration-borde underline-offset-4 hover:decoration-negro disabled:text-suave';
const AYUDA = '!mt-1.5 text-sm text-suave';
/** Lo que va debajo del botón, centrado con él. */
const DEBAJO = 'mt-2 flex flex-wrap justify-center gap-x-6';

/** El email escrito, para no repetirlo al ir a recuperar la contraseña. Nunca en la dirección. */
let emailEscrito = '';
/** Tiqsi ya ha subido: al pasar de una pantalla del acceso a otra no se repite; al recargar, sí (PC-33). */
let yaSubio = false;

export function Entrar() {
  const [email, setEmail] = useState(emailEscrito);
  const [password, setPassword] = useState('');
  const a = useAccion();
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    void a.hacer(() => entrar(email.trim(), password), '');
  };
  return (
    <Recepcion titulo="Hola de nuevo" sub="Entra para ver tu agenda y lo que Tiqsi ha reservado.">
      <form onSubmit={enviar} className="flex flex-col gap-5">
        {sesionCaducada() ? (
          <p role="status" className="rounded-bloque bg-fondo-cerrado px-4 py-3.5">Tu sesión ha caducado. Vuelve a entrar y seguimos donde lo dejaste.</p>
        ) : null}
        <div>
          <label className="etiqueta" htmlFor="email">Email</label>
          <input id="email" className={CAMPO} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail((emailEscrito = e.target.value))} />
        </div>
        <Contrasena etiqueta="Contraseña" autoComplete="current-password" valor={password} poner={setPassword} />
        <div>
          <button type="submit" className={BOTON} disabled={a.ocupado}>{a.ocupado ? 'Entrando…' : 'Entrar'}</button>
          <Aviso error={a.error} />
          <div className={DEBAJO}><a href="#/recuperar" className={ENLACE}>¿Has olvidado tu contraseña?</a></div>
        </div>
      </form>
      <p className="border-t border-linea pt-6 text-center text-sm text-suave"><strong className="block font-medium text-negro">¿Es tu primera vez?</strong> Entra con el enlace que te ha pasado mazzmkt.</p>
    </Recepcion>
  );
}

/** PC-34: primero el email; después, el código que le llega y la contraseña nueva. */
export function Recuperar() {
  const [email, setEmail] = useState(emailEscrito);
  const [pedido, setPedido] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [password, setPassword] = useState('');
  const [repetida, setRepetida] = useState('');
  const [distintas, setDistintas] = useState(false);
  const a = useAccion();
  const otro = useAccion();
  const volver = <a href="#/" className={ENLACE}>Volver a entrar</a>;

  const pedir = (e: FormEvent) => {
    e.preventDefault();
    void a.hacer(async () => {
      await pedirRecuperar(email.trim());
      setPedido(true);
    }, '');
  };
  const cambiar = (e: FormEvent) => {
    e.preventDefault();
    setDistintas(password !== repetida);
    if (password === repetida) void a.hacer(() => cambiarPassword(email.trim(), codigo.trim(), password), '');
  };

  if (!pedido) {
    return (
      <Recepcion titulo="Recupera tu contraseña" sub="Escribe el email con el que entras y te enviamos un código para elegir otra.">
        <form onSubmit={pedir} className="flex flex-col gap-5">
          <div>
            <label className="etiqueta" htmlFor="email">Email</label>
            <input id="email" className={CAMPO} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail((emailEscrito = e.target.value))} />
          </div>
          <div>
            <button type="submit" className={BOTON} disabled={a.ocupado}>{a.ocupado ? 'Enviando…' : 'Enviarme el código'}</button>
            <Aviso error={a.error} />
            <div className={DEBAJO}>{volver}</div>
          </div>
        </form>
      </Recepcion>
    );
  }
  return (
    <Recepcion titulo="Elige otra contraseña" sub={<>Si <strong className="font-medium text-negro [overflow-wrap:anywhere]">{email.trim()}</strong> tiene cuenta, le acaba de llegar un código. Si no lo ves, mira en el correo no deseado.</>}>
      <form onSubmit={cambiar} className="flex flex-col gap-5">
        <input type="hidden" autoComplete="username" value={email.trim()} readOnly />
        <Codigo valor={codigo} poner={setCodigo}>
          <button type="button" className={ENLACE} disabled={otro.ocupado} onClick={() => void otro.hacer(() => pedirRecuperar(email.trim()).then(() => setCodigo('')), 'Hecho. Usa solo el código del último correo.')}>{otro.ocupado ? 'Enviando…' : 'Enviar otro código'}</button>
          <Aviso error={otro.error} ok={otro.ok} />
        </Codigo>
        <Contrasena etiqueta="Contraseña nueva" autoComplete="new-password" minimo={10} ayuda="Al menos 10 caracteres." valor={password} poner={setPassword} />
        <Repetida valor={repetida} poner={setRepetida} />
        <div>
          <button type="submit" className={BOTON} disabled={a.ocupado}>{a.ocupado ? 'Guardando…' : 'Guardar y entrar'}</button>
          <Aviso error={distintas ? NO_COINCIDEN : a.error} />
          <div className={DEBAJO}>
            <button type="button" className={ENLACE} onClick={() => setPedido(false)}>Usar otro email</button>
            {volver}
          </div>
        </div>
      </form>
    </Recepcion>
  );
}

/** Con el enlace: se manda el código al email de la invitación y se crea la cuenta. */
export function CrearCuenta({ token }: { token: string }) {
  const [paso, setPaso] = useState<'abriendo' | 'codigo' | 'roto' | 'fallo'>('abriendo');
  const [negocio, setNegocio] = useState('');
  const [correo, setCorreo] = useState('');
  const [codigo, setCodigo] = useState('');
  const [password, setPassword] = useState('');
  const [repetida, setRepetida] = useState('');
  const [fallo, setFallo] = useState<string | null>(null);
  const a = useAccion();
  const otro = useAccion();

  const abrir = useCallback(async (sigue: () => boolean) => {
    setPaso('abriendo');
    setFallo(null);
    try {
      const r = await abrirInvitacion(token);
      if (!sigue()) return;
      setNegocio(r.negocio);
      setCorreo(r.email);
      setFallo(r.codigoEstado === 'fallido' ? SIN_CODIGO : null);
      setPaso('codigo');
    } catch (e) {
      if (!sigue()) return;
      const enlaceMal = e instanceof ErrorApi && e.status === 404;
      setFallo(e instanceof ErrorApi ? e.message : 'No hay conexión. Compruébala y vuelve a intentarlo.');
      setPaso(enlaceMal ? 'roto' : 'fallo');
    }
  }, [token]);

  useEffect(() => {
    let vivo = true;
    void abrir(() => vivo);
    return () => {
      vivo = false;
    };
  }, [abrir]);

  const crear = (e: FormEvent) => {
    e.preventDefault();
    if (password !== repetida) {
      setFallo(NO_COINCIDEN);
      return;
    }
    setFallo(null);
    void a.hacer(() => crearCuenta(token, codigo.trim(), password), '');
  };
  const enviarOtro = () => {
    setFallo(null);
    void otro.hacer(async () => {
      // Abrir el enlace otra vez manda un código nuevo y anula el anterior.
      const r = await abrirInvitacion(token);
      if (r.codigoEstado === 'fallido') throw new ErrorApi(502, SIN_CODIGO, { ...r });
      setCodigo('');
    }, 'Te hemos enviado otro código. El anterior ya no vale.');
  };

  if (paso === 'abriendo') return <Recepcion titulo="Un momento…" sub="Comprobando tu enlace." />;
  if (paso === 'roto') {
    return (
      <Recepcion titulo="Este enlace ya no sirve" sub={fallo}>
        <p className="text-suave">Si ya tienes cuenta, <a className="text-negro" href="#/">entra con tu email y tu contraseña</a>.</p>
      </Recepcion>
    );
  }
  if (paso === 'fallo') {
    return (
      <Recepcion titulo="No hemos podido abrir tu enlace" sub={fallo}>
        <button type="button" className={BOTON} onClick={() => void abrir(() => true)}>Volver a intentarlo</button>
      </Recepcion>
    );
  }
  return (
    <Recepcion titulo={`Bienvenida al portal de ${negocio}`} sub="Confirma que eres tú con el código y elige tu contraseña. Solo se hace la primera vez.">
      <form onSubmit={crear} className="flex flex-col gap-5">
        <div>
          <label className="etiqueta" htmlFor="email">Tu email</label>
          <input id="email" className={`${CAMPO} !border-transparent !bg-fondo-cerrado`} type="email" autoComplete="username" readOnly aria-describedby="email-ayuda" value={correo} />
          <p id="email-ayuda" className={AYUDA}>Con él entrarás siempre. ¿No es el tuyo? Díselo a mazzmkt.</p>
        </div>
        <Codigo valor={codigo} poner={setCodigo}>
          <button type="button" className={ENLACE} disabled={otro.ocupado} onClick={enviarOtro}>{otro.ocupado ? 'Enviando…' : 'Enviar otro código'}</button>
          <Aviso error={otro.error} ok={otro.ok} />
        </Codigo>
        <Contrasena etiqueta="Elige tu contraseña" autoComplete="new-password" minimo={10} ayuda="Al menos 10 caracteres." valor={password} poner={setPassword} />
        <Repetida valor={repetida} poner={setRepetida} />
        <div>
          <button type="submit" className={BOTON} disabled={a.ocupado}>{a.ocupado ? 'Creando…' : 'Crear mi cuenta'}</button>
          <Aviso error={fallo ?? a.error} />
        </div>
      </form>
    </Recepcion>
  );
}

const NO_COINCIDEN = 'Las dos contraseñas no coinciden.';
const SIN_CODIGO = 'No hemos podido enviarte el código. Pide otro en un momento.';

/** El código de seis cifras que llega por email; dentro va el botón para pedir otro. */
function Codigo({ valor, poner, children }: { valor: string; poner: (v: string) => void; children: ReactNode }) {
  return (
    <div>
      <label className="etiqueta" htmlFor="codigo">Código que te hemos enviado</label>
      <input id="codigo" className={`${CAMPO} tabular-nums`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required aria-describedby="codigo-ayuda" value={valor} onChange={(e) => poner(e.target.value)} />
      <p id="codigo-ayuda" className={AYUDA}>Está en tu correo y caduca en 10 minutos.</p>
      {/* El botón mide 44 px para el dedo; lo que le sobra por abajo no suma al hueco entre campos. */}
      <div className="-mb-3">{children}</div>
    </div>
  );
}

function Repetida({ valor, poner }: { valor: string; poner: (v: string) => void }) {
  return (
    <div>
      <label className="etiqueta" htmlFor="repetida">Repítela</label>
      <input id="repetida" className={CAMPO} type="password" autoComplete="new-password" required value={valor} onChange={(e) => poner(e.target.value)} />
    </div>
  );
}

/** Una contraseña, con el botón para comprobar lo que se ha escrito. */
function Contrasena({ etiqueta, autoComplete, minimo, ayuda, valor, poner }: { etiqueta: string; autoComplete: string; minimo?: number; ayuda?: string; valor: string; poner: (v: string) => void }) {
  const [vista, setVista] = useState(false);
  return (
    <div>
      <label className="etiqueta" htmlFor="password">{etiqueta}</label>
      <div className="relative">
        <input id="password" className={`${CAMPO} !pr-13`} type={vista ? 'text' : 'password'} autoComplete={autoComplete} required minLength={minimo} aria-describedby={ayuda ? 'password-ayuda' : undefined} value={valor} onChange={(e) => poner(e.target.value)} />
        <button type="button" aria-label={vista ? 'Ocultar la contraseña' : 'Ver la contraseña'} className="absolute right-0.5 top-0.5 flex h-11 w-11 items-center justify-center rounded-campo text-suave hover:text-negro" onClick={() => setVista((v) => !v)}><Icono n={vista ? 'ocultar' : 'ver'} /></button>
      </div>
      {ayuda ? <p id="password-ayuda" className={AYUDA}>{ayuda}</p> : null}
    </div>
  );
}

/**
 * El marco del acceso (PC-33): partido en dos desde 1024 px; por debajo, lo negro
 * va arriba. El logo, pequeño; la que manda es la mascota, que se asoma por abajo
 * a la derecha (`.tq-asoma`). Al abrir la página sube y, al llegar, suena como en
 * el Inicio: todo en CSS, sin esperar por ella. «mazzmkt», siempre en minúsculas.
 */
function Recepcion({ titulo, sub, children }: { titulo: string; sub?: ReactNode; children?: ReactNode }) {
  const [sube] = useState(() => !yaSubio);
  useEffect(() => {
    yaSubio = true;
  }, []);
  return (
    <div className="flex min-h-dvh flex-col bg-negro lg:flex-row lg:bg-blanco lg:p-4">
      <header className={`tq-asoma ${sube ? 'tq-asoma--sube' : ''} relative overflow-hidden px-6 pb-14 pt-6 text-blanco lg:min-w-0 lg:flex-1 lg:rounded-hoja lg:bg-negro lg:px-10 lg:py-9`}>
        <div className="mx-auto flex max-w-[460px] items-center justify-between gap-3 lg:max-w-none">
          <Logo className="w-20 lg:w-[88px]" />
          <span className="text-sm text-texto-suave-sobre-negro">by mazzmkt</span>
        </div>
        <div className="mx-auto max-w-[460px] pt-8 lg:mx-0 lg:max-w-[620px] lg:pt-[9vh]">
          <p className="tq-titular max-w-[7.5em] !text-[28px] lg:max-w-none lg:!text-[clamp(40px,3.7vw,60px)]">Mientras tú atiendes, Tiqsi da las citas.</p>
        </div>
        <Mascota tam={216} tipo={sube ? 'noche' : 'normal'} />
      </header>
      <main className="flex min-w-0 flex-1 justify-center rounded-t-hoja bg-fondo px-6 pb-10 pt-8 lg:items-center lg:rounded-none lg:bg-blanco lg:p-11">
        <div className="flex w-full max-w-[460px] flex-col gap-6 text-base lg:max-w-[400px] lg:gap-8 [&_.tq-aviso]:font-medium">
          <div>
            <h1 className="tq-titulo-pantalla text-balance [overflow-wrap:anywhere] max-lg:!text-[28px]">{titulo}</h1>
            {sub ? <p className="!mt-2 text-suave">{sub}</p> : null}
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
