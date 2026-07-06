import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Car,
  CheckCircle2,
  Clock3,
  History,
  ListFilter,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Navigation,
  Plus,
  RefreshCw,
  Route,
  ShieldCheck,
  Star,
  UserRound,
} from 'lucide-react';
import {
  TOKEN_KEY,
  acceptTrip,
  completeTrip,
  createTrip,
  getAvailableDrivers,
  getDriverTrips,
  getErrorMessage,
  getMe,
  getPassengerTrips,
  getPendingTrips,
  getTrip,
  login,
  rateTrip,
  register,
} from './api';
import type { Role, Trip, TripStatus, User } from './types';

type View =
  | { name: 'dashboard' }
  | { name: 'request' }
  | { name: 'history' }
  | { name: 'detail'; tripId: number };

const statusLabels: Record<TripStatus, string> = {
  PENDING: 'Pendiente',
  IN_PROGRESS: 'En curso',
  COMPLETED: 'Completado',
};

const statusOrder: TripStatus[] = ['PENDING', 'IN_PROGRESS', 'COMPLETED'];

const formatDate = (value: string | null): string => {
  if (!value) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-PE', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
};

const fullName = (user: User): string => `${user.firstName} ${user.lastName}`;

function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<View>({ name: 'dashboard' });
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionError, setSessionError] = useState('');

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setView({ name: 'dashboard' });
  }, []);

  const refreshUser = useCallback(async () => {
    const profile = await getMe();
    setUser(profile);
    return profile;
  }, []);

  useEffect(() => {
    const onExpired = () => {
      setSessionError('Tu sesion expiro. Vuelve a iniciar sesion.');
      logout();
    };
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, [logout]);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      if (!token) {
        setCheckingSession(false);
        return;
      }

      try {
        const profile = await refreshUser();
        if (active) {
          setUser(profile);
          setSessionError('');
        }
      } catch (error) {
        if (active) {
          setSessionError(getErrorMessage(error));
          logout();
        }
      } finally {
        if (active) {
          setCheckingSession(false);
        }
      }
    }

    restoreSession();
    return () => {
      active = false;
    };
  }, [logout, refreshUser, token]);

  const handleAuthenticated = async (newToken: string) => {
    localStorage.setItem(TOKEN_KEY, newToken);
    setToken(newToken);
    const profile = await refreshUser();
    setUser(profile);
    setSessionError('');
    setView({ name: 'dashboard' });
  };

  if (checkingSession) {
    return (
      <main className="boot-screen">
        <Loader2 className="spin" size={26} />
        <span>Cargando sesion</span>
      </main>
    );
  }

  if (!token || !user) {
    return <AuthScreen error={sessionError} onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand-button" type="button" onClick={() => setView({ name: 'dashboard' })}>
          <span className="brand-mark">
            <Car size={20} />
          </span>
          <span>
            <strong>Uber CS2031</strong>
            <small>{user.role === 'PASSENGER' ? 'Pasajero' : 'Conductor'}</small>
          </span>
        </button>

        <nav className="nav-actions" aria-label="Navegacion principal">
          <button type="button" className="icon-button" onClick={() => setView({ name: 'dashboard' })}>
            <Route size={18} />
            <span>Panel</span>
          </button>
          <button type="button" className="icon-button" onClick={() => setView({ name: 'history' })}>
            <History size={18} />
            <span>Historial</span>
          </button>
          <button type="button" className="icon-button ghost" onClick={logout}>
            <LogOut size={18} />
            <span>Salir</span>
          </button>
        </nav>
      </header>

      <main className="main-shell">
        <section className="profile-strip">
          <div>
            <p className="eyebrow">{user.email}</p>
            <h1>{fullName(user)}</h1>
          </div>
          <div className="profile-metrics">
            {user.role === 'DRIVER' && (
              <Metric label="Rating" value={user.rating.toFixed(1)} icon={<Star size={18} />} />
            )}
            <Metric
              label="Estado"
              value={user.role === 'DRIVER' ? (user.available ? 'Disponible' : 'Ocupado') : 'Activo'}
              icon={<ShieldCheck size={18} />}
            />
          </div>
        </section>

        {view.name === 'dashboard' && user.role === 'PASSENGER' && (
          <PassengerDashboard
            user={user}
            onRequestTrip={() => setView({ name: 'request' })}
            onHistory={() => setView({ name: 'history' })}
            onOpenTrip={(tripId) => setView({ name: 'detail', tripId })}
          />
        )}

        {view.name === 'dashboard' && user.role === 'DRIVER' && (
          <DriverDashboard
            onOpenHistory={() => setView({ name: 'history' })}
            onOpenTrip={(tripId) => setView({ name: 'detail', tripId })}
            onTripAccepted={(tripId) => {
              refreshUser().catch(() => undefined);
              setView({ name: 'detail', tripId });
            }}
          />
        )}

        {view.name === 'request' && user.role === 'PASSENGER' && (
          <RequestTripScreen
            onBack={() => setView({ name: 'dashboard' })}
            onCreated={(tripId) => setView({ name: 'detail', tripId })}
          />
        )}

        {view.name === 'history' && (
          <HistoryScreen
            role={user.role}
            onBack={() => setView({ name: 'dashboard' })}
            onOpenTrip={(tripId) => setView({ name: 'detail', tripId })}
          />
        )}

        {view.name === 'detail' && (
          <TripDetailScreen
            role={user.role}
            tripId={view.tripId}
            currentUser={user}
            onBack={() => setView({ name: 'dashboard' })}
            onChanged={() => refreshUser().catch(() => undefined)}
          />
        )}
      </main>
    </div>
  );
}

interface AuthScreenProps {
  error: string;
  onAuthenticated: (token: string) => Promise<void>;
}

function AuthScreen({ error, onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<Role>('PASSENGER');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('ana@uber.com');
  const [password, setPassword] = useState('pass123');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(error);

  useEffect(() => {
    setFormError(error);
  }, [error]);

  const demoAccounts = role === 'PASSENGER'
    ? [
        { label: 'Ana', email: 'ana@uber.com' },
        { label: 'Mario', email: 'mario@uber.com' },
      ]
    : [
        { label: 'Carlos', email: 'carlos@uber.com' },
        { label: 'Lucia', email: 'lucia@uber.com' },
      ];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFormError('');

    try {
      const auth =
        mode === 'login'
          ? await login({ email, password })
          : await register({ firstName, lastName, email, password, role });
      await onAuthenticated(auth.token);
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-screen">
      <section className="auth-panel" aria-labelledby="auth-title">
        <div className="auth-copy">
          <span className="brand-mark large">
            <Car size={28} />
          </span>
          <div>
            <p className="eyebrow">CS2031 E2E</p>
            <h1 id="auth-title">Uber Clone</h1>
          </div>
        </div>

        <div className="mode-tabs" role="tablist" aria-label="Modo de acceso">
          <button
            type="button"
            className={mode === 'login' ? 'active' : ''}
            onClick={() => setMode('login')}
            aria-pressed={mode === 'login'}
          >
            <LogIn size={17} />
            Login
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'active' : ''}
            onClick={() => setMode('register')}
            aria-pressed={mode === 'register'}
          >
            <Plus size={17} />
            Registro
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <fieldset className="segmented-field">
            <legend>Rol</legend>
            <div className="segmented-control">
              <button
                type="button"
                className={role === 'PASSENGER' ? 'selected' : ''}
                onClick={() => setRole('PASSENGER')}
              >
                <UserRound size={16} />
                Pasajero
              </button>
              <button
                type="button"
                className={role === 'DRIVER' ? 'selected' : ''}
                onClick={() => setRole('DRIVER')}
              >
                <Car size={16} />
                Conductor
              </button>
            </div>
          </fieldset>

          {mode === 'register' && (
            <div className="form-grid two">
              <label>
                Nombre
                <input value={firstName} onChange={(event) => setFirstName(event.target.value)} required />
              </label>
              <label>
                Apellido
                <input value={lastName} onChange={(event) => setLastName(event.target.value)} required />
              </label>
            </div>
          )}

          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={password}
              minLength={6}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
            />
          </label>

          {mode === 'login' && (
            <div className="demo-row" aria-label="Usuarios seed">
              {demoAccounts.map((account) => (
                <button
                  key={account.email}
                  type="button"
                  className="chip"
                  onClick={() => {
                    setEmail(account.email);
                    setPassword('pass123');
                  }}
                >
                  <UserRound size={15} />
                  {account.label}
                </button>
              ))}
            </div>
          )}

          {formError && <p className="alert error">{formError}</p>}

          <button className="primary-action" type="submit" disabled={submitting}>
            {submitting ? <Loader2 className="spin" size={18} /> : mode === 'login' ? <LogIn size={18} /> : <Plus size={18} />}
            {mode === 'login' ? 'Entrar' : 'Crear cuenta'}
          </button>
        </form>
      </section>
    </main>
  );
}

interface PassengerDashboardProps {
  user: User;
  onRequestTrip: () => void;
  onHistory: () => void;
  onOpenTrip: (tripId: number) => void;
}

function PassengerDashboard({ user, onRequestTrip, onHistory, onOpenTrip }: PassengerDashboardProps) {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadTrips = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setTrips(await getPassengerTrips());
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTrips();
  }, [loadTrips]);

  const activeTrips = trips.filter((trip) => trip.status !== 'COMPLETED');

  return (
    <div className="screen-stack">
      <div className="toolbar">
        <div>
          <p className="eyebrow">Pasajero</p>
          <h2>Hola, {user.firstName}</h2>
        </div>
        <div className="toolbar-actions">
          <button type="button" className="secondary-action" onClick={onHistory}>
            <History size={18} />
            Historial
          </button>
          <button type="button" className="primary-action compact" onClick={onRequestTrip}>
            <Plus size={18} />
            Pedir viaje
          </button>
        </div>
      </div>

      <div className="summary-grid">
        <Metric label="Viajes activos" value={activeTrips.length.toString()} icon={<Clock3 size={18} />} />
        <Metric label="Total viajes" value={trips.length.toString()} icon={<Route size={18} />} />
        <Metric
          label="Ultimo estado"
          value={trips[0] ? statusLabels[trips[0].status] : 'Sin viajes'}
          icon={<ListFilter size={18} />}
        />
      </div>

      <section className="content-section">
        <SectionHeader title="Mis viajes" onRefresh={loadTrips} loading={loading} />
        {error && <p className="alert error">{error}</p>}
        <TripCardList trips={trips} emptyText="No tienes viajes registrados." onOpenTrip={onOpenTrip} />
      </section>
    </div>
  );
}

interface RequestTripScreenProps {
  onBack: () => void;
  onCreated: (tripId: number) => void;
}

function RequestTripScreen({ onBack, onCreated }: RequestTripScreenProps) {
  const [drivers, setDrivers] = useState<User[]>([]);
  const [pickupAddress, setPickupAddress] = useState('Av. Javier Prado 100');
  const [dropoffAddress, setDropoffAddress] = useState('Miraflores, Lima');
  const [loadingDrivers, setLoadingDrivers] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadDrivers = useCallback(async () => {
    setLoadingDrivers(true);
    setError('');
    try {
      setDrivers(await getAvailableDrivers());
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoadingDrivers(false);
    }
  }, []);

  useEffect(() => {
    loadDrivers();
  }, [loadDrivers]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const trip = await createTrip({ pickupAddress, dropoffAddress });
      onCreated(trip.id);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="screen-stack">
      <button type="button" className="text-action" onClick={onBack}>
        <ArrowLeft size={18} />
        Volver
      </button>

      <div className="split-layout">
        <section className="tool-panel" aria-labelledby="request-title">
          <div className="section-heading">
            <p className="eyebrow">Nuevo viaje</p>
            <h2 id="request-title">Solicitar viaje</h2>
          </div>
          <form className="stacked-form" onSubmit={handleSubmit}>
            <label>
              Origen
              <span className="input-with-icon">
                <MapPin size={17} />
                <input
                  value={pickupAddress}
                  onChange={(event) => setPickupAddress(event.target.value)}
                  required
                />
              </span>
            </label>
            <label>
              Destino
              <span className="input-with-icon">
                <Navigation size={17} />
                <input
                  value={dropoffAddress}
                  onChange={(event) => setDropoffAddress(event.target.value)}
                  required
                />
              </span>
            </label>

            {error && <p className="alert error">{error}</p>}

            <button className="primary-action" type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="spin" size={18} /> : <Car size={18} />}
              Confirmar viaje
            </button>
          </form>
        </section>

        <section className="content-section">
          <SectionHeader title="Conductores disponibles" onRefresh={loadDrivers} loading={loadingDrivers} />
          <div className="driver-grid">
            {drivers.map((driver) => (
              <article className="driver-card" key={driver.id}>
                <div className="avatar">
                  <Car size={18} />
                </div>
                <div>
                  <strong>{fullName(driver)}</strong>
                  <span>{driver.email}</span>
                </div>
                <span className="rating-pill">
                  <Star size={15} />
                  {driver.rating.toFixed(1)}
                </span>
              </article>
            ))}
            {!loadingDrivers && drivers.length === 0 && (
              <p className="empty-state">No hay conductores disponibles.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

interface DriverDashboardProps {
  onOpenHistory: () => void;
  onOpenTrip: (tripId: number) => void;
  onTripAccepted: (tripId: number) => void;
}

function DriverDashboard({ onOpenHistory, onOpenTrip, onTripAccepted }: DriverDashboardProps) {
  const [pendingTrips, setPendingTrips] = useState<Trip[]>([]);
  const [myTrips, setMyTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyTripId, setBusyTripId] = useState<number | null>(null);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [pending, driverTrips] = await Promise.all([getPendingTrips(), getDriverTrips()]);
      setPendingTrips(pending);
      setMyTrips(driverTrips);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const activeTrip = myTrips.find((trip) => trip.status === 'IN_PROGRESS');
  const completedTrips = myTrips.filter((trip) => trip.status === 'COMPLETED');

  async function handleAccept(tripId: number) {
    setBusyTripId(tripId);
    setError('');
    try {
      const trip = await acceptTrip(tripId);
      await loadDashboard();
      onTripAccepted(trip.id);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyTripId(null);
    }
  }

  return (
    <div className="screen-stack">
      <div className="toolbar">
        <div>
          <p className="eyebrow">Conductor</p>
          <h2>Viajes disponibles</h2>
        </div>
        <div className="toolbar-actions">
          <button type="button" className="secondary-action" onClick={loadDashboard}>
            {loading ? <Loader2 className="spin" size={18} /> : <RefreshCw size={18} />}
            Actualizar
          </button>
          <button type="button" className="secondary-action" onClick={onOpenHistory}>
            <History size={18} />
            Historial
          </button>
        </div>
      </div>

      {error && <p className="alert error">{error}</p>}

      {activeTrip && (
        <section className="active-trip-band">
          <div>
            <p className="eyebrow">Viaje activo</p>
            <h3>{activeTrip.pickupAddress}</h3>
            <span>Destino: {activeTrip.dropoffAddress}</span>
          </div>
          <button type="button" className="primary-action compact" onClick={() => onOpenTrip(activeTrip.id)}>
            <Route size={18} />
            Ver detalle
          </button>
        </section>
      )}

      <section className="content-section">
        <SectionHeader title="Pendientes" onRefresh={loadDashboard} loading={loading} />
        <div className="trip-grid">
          {pendingTrips.map((trip) => (
            <article className="trip-card" key={trip.id}>
              <TripCardBody trip={trip} />
              <button
                type="button"
                className="primary-action compact"
                onClick={() => handleAccept(trip.id)}
                disabled={busyTripId === trip.id}
              >
                {busyTripId === trip.id ? <Loader2 className="spin" size={18} /> : <CheckCircle2 size={18} />}
                Aceptar
              </button>
            </article>
          ))}
          {!loading && pendingTrips.length === 0 && <p className="empty-state">No hay viajes pendientes.</p>}
        </div>
      </section>

      <section className="content-section">
        <div className="section-heading inline">
          <div>
            <p className="eyebrow">Resumen</p>
            <h2>Completados recientes</h2>
          </div>
          <button type="button" className="text-action" onClick={onOpenHistory}>
            <History size={18} />
            Ver todo
          </button>
        </div>
        <TripCardList trips={completedTrips.slice(0, 3)} emptyText="Aun no tienes viajes completados." onOpenTrip={onOpenTrip} />
      </section>
    </div>
  );
}

interface TripDetailScreenProps {
  role: Role;
  tripId: number;
  currentUser: User;
  onBack: () => void;
  onChanged: () => void;
}

function TripDetailScreen({ role, tripId, currentUser, onBack, onChanged }: TripDetailScreenProps) {
  const [trip, setTrip] = useState<Trip | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadTrip = useCallback(async (showLoading = true) => {
    if (showLoading) {
      setLoading(true);
    }
    setError('');
    try {
      setTrip(await getTrip(tripId));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  }, [tripId]);

  useEffect(() => {
    loadTrip();
  }, [loadTrip]);

  useEffect(() => {
    if (!trip || trip.status === 'COMPLETED') {
      return undefined;
    }
    const timer = window.setInterval(() => loadTrip(false), 4000);
    return () => window.clearInterval(timer);
  }, [loadTrip, trip]);

  async function handleComplete() {
    setSubmitting(true);
    setError('');
    try {
      const updated = await completeTrip(tripId);
      setTrip(updated);
      onChanged();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const updated = await rateTrip(tripId, { rating, comment: comment.trim() || undefined });
      setTrip(updated);
      onChanged();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  const canRate = role === 'PASSENGER' && trip?.status === 'COMPLETED' && trip.passengerRating === null;
  const canComplete =
    role === 'DRIVER' &&
    trip?.status === 'IN_PROGRESS' &&
    trip.driver?.id === currentUser.id;

  return (
    <div className="screen-stack">
      <button type="button" className="text-action" onClick={onBack}>
        <ArrowLeft size={18} />
        Volver
      </button>

      {loading && (
        <p className="loading-row">
          <Loader2 className="spin" size={18} />
          Cargando viaje
        </p>
      )}
      {error && <p className="alert error">{error}</p>}

      {trip && (
        <div className="detail-layout">
          <section className="trip-detail" aria-labelledby="trip-title">
            <div className="section-heading inline">
              <div>
                <p className="eyebrow">Viaje #{trip.id}</p>
                <h2 id="trip-title">{statusLabels[trip.status]}</h2>
              </div>
              <StatusBadge status={trip.status} />
            </div>

            <div className="route-timeline">
              <RoutePoint icon={<MapPin size={18} />} label="Origen" value={trip.pickupAddress} />
              <RoutePoint icon={<Navigation size={18} />} label="Destino" value={trip.dropoffAddress} />
            </div>

            <div className="detail-grid">
              <InfoBlock label="Solicitado" value={formatDate(trip.requestedAt)} />
              <InfoBlock label="Aceptado" value={formatDate(trip.acceptedAt)} />
              <InfoBlock label="Completado" value={formatDate(trip.completedAt)} />
            </div>

            {role === 'PASSENGER' && (
              <ParticipantPanel
                title="Conductor"
                empty="Buscando conductor..."
                user={trip.driver}
                meta={trip.driver ? `Rating ${trip.driver.rating.toFixed(1)}` : undefined}
              />
            )}

            {role === 'DRIVER' && (
              <ParticipantPanel
                title="Pasajero"
                user={trip.passenger}
                meta={trip.passenger.email}
              />
            )}

            {canComplete && (
              <button type="button" className="primary-action" onClick={handleComplete} disabled={submitting}>
                {submitting ? <Loader2 className="spin" size={18} /> : <CheckCircle2 size={18} />}
                Completar viaje
              </button>
            )}

            {role === 'DRIVER' && trip.status === 'COMPLETED' && (
              <p className="alert success">Viaje completado el {formatDate(trip.completedAt)}.</p>
            )}
          </section>

          <aside className="tool-panel">
            <div className="section-heading">
              <p className="eyebrow">Calificacion</p>
              <h2>Experiencia</h2>
            </div>

            {canRate && (
              <form className="stacked-form" onSubmit={handleRate}>
                <label>
                  Estrellas
                  <input
                    type="range"
                    min="1"
                    max="5"
                    value={rating}
                    onChange={(event) => setRating(Number(event.target.value))}
                  />
                </label>
                <div className="star-row" aria-label={`${rating} estrellas`}>
                  {Array.from({ length: 5 }).map((_, index) => (
                    <button
                      type="button"
                      key={index}
                      className={index < rating ? 'star active' : 'star'}
                      onClick={() => setRating(index + 1)}
                      aria-label={`${index + 1} estrellas`}
                    >
                      <Star size={22} />
                    </button>
                  ))}
                </div>
                <label>
                  Comentario
                  <textarea value={comment} onChange={(event) => setComment(event.target.value)} rows={4} />
                </label>
                <button className="primary-action" type="submit" disabled={submitting}>
                  {submitting ? <Loader2 className="spin" size={18} /> : <Star size={18} />}
                  Calificar
                </button>
              </form>
            )}

            {!canRate && (
              <div className="rating-summary">
                <span className="rating-pill">
                  <Star size={15} />
                  {trip.passengerRating ?? 'Sin rating'}
                </span>
                <p>{trip.ratingComment || 'Sin comentario registrado.'}</p>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

interface HistoryScreenProps {
  role: Role;
  onBack: () => void;
  onOpenTrip: (tripId: number) => void;
}

function HistoryScreen({ role, onBack, onOpenTrip }: HistoryScreenProps) {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [filter, setFilter] = useState<TripStatus | 'ALL'>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadTrips = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setTrips(role === 'PASSENGER' ? await getPassengerTrips() : await getDriverTrips());
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    loadTrips();
  }, [loadTrips]);

  const filteredTrips = filter === 'ALL' ? trips : trips.filter((trip) => trip.status === filter);

  return (
    <div className="screen-stack">
      <button type="button" className="text-action" onClick={onBack}>
        <ArrowLeft size={18} />
        Volver
      </button>

      <section className="content-section">
        <div className="section-heading inline">
          <div>
            <p className="eyebrow">{role === 'PASSENGER' ? 'Pasajero' : 'Conductor'}</p>
            <h2>Historial</h2>
          </div>
          <button type="button" className="secondary-action" onClick={loadTrips}>
            {loading ? <Loader2 className="spin" size={18} /> : <RefreshCw size={18} />}
            Actualizar
          </button>
        </div>

        <div className="filter-bar" aria-label="Filtro de estado">
          <button className={filter === 'ALL' ? 'selected' : ''} type="button" onClick={() => setFilter('ALL')}>
            Todo
          </button>
          {statusOrder.map((status) => (
            <button
              className={filter === status ? 'selected' : ''}
              type="button"
              key={status}
              onClick={() => setFilter(status)}
            >
              {statusLabels[status]}
            </button>
          ))}
        </div>

        {error && <p className="alert error">{error}</p>}

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Estado</th>
                <th>Origen</th>
                <th>Destino</th>
                <th>Fecha</th>
                <th>Accion</th>
              </tr>
            </thead>
            <tbody>
              {filteredTrips.map((trip) => (
                <tr key={trip.id}>
                  <td>#{trip.id}</td>
                  <td>
                    <StatusBadge status={trip.status} />
                  </td>
                  <td>{trip.pickupAddress}</td>
                  <td>{trip.dropoffAddress}</td>
                  <td>{formatDate(trip.requestedAt)}</td>
                  <td>
                    <button type="button" className="text-action" onClick={() => onOpenTrip(trip.id)}>
                      <Route size={17} />
                      Ver
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && filteredTrips.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    <p className="empty-state">No hay viajes para este filtro.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

interface TripCardListProps {
  trips: Trip[];
  emptyText: string;
  onOpenTrip: (tripId: number) => void;
}

function TripCardList({ trips, emptyText, onOpenTrip }: TripCardListProps) {
  return (
    <div className="trip-grid">
      {trips.map((trip) => (
        <article className="trip-card" key={trip.id}>
          <TripCardBody trip={trip} />
          <button type="button" className="secondary-action compact" onClick={() => onOpenTrip(trip.id)}>
            <Route size={18} />
            Detalle
          </button>
        </article>
      ))}
      {trips.length === 0 && <p className="empty-state">{emptyText}</p>}
    </div>
  );
}

function TripCardBody({ trip }: { trip: Trip }) {
  return (
    <>
      <div className="trip-card-head">
        <strong>Viaje #{trip.id}</strong>
        <StatusBadge status={trip.status} />
      </div>
      <div className="route-mini">
        <span>
          <MapPin size={16} />
          {trip.pickupAddress}
        </span>
        <span>
          <Navigation size={16} />
          {trip.dropoffAddress}
        </span>
      </div>
      <small>{formatDate(trip.requestedAt)}</small>
    </>
  );
}

function StatusBadge({ status }: { status: TripStatus }) {
  return <span className={`status-badge ${status.toLowerCase()}`}>{statusLabels[status]}</span>;
}

function Metric({ label, value, icon }: { label: string; value: string; icon: JSX.Element }) {
  return (
    <div className="metric">
      <span>{icon}</span>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

function SectionHeader({
  title,
  onRefresh,
  loading,
}: {
  title: string;
  onRefresh: () => void;
  loading: boolean;
}) {
  return (
    <div className="section-heading inline">
      <h2>{title}</h2>
      <button type="button" className="secondary-action" onClick={onRefresh}>
        {loading ? <Loader2 className="spin" size={18} /> : <RefreshCw size={18} />}
        Actualizar
      </button>
    </div>
  );
}

function RoutePoint({ icon, label, value }: { icon: JSX.Element; label: string; value: string }) {
  return (
    <div className="route-point">
      <span>{icon}</span>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

function InfoBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="info-block">
      <small>{label}</small>
      <strong>{value}</strong>
    </div>
  );
}

function ParticipantPanel({
  title,
  user,
  meta,
  empty,
}: {
  title: string;
  user: User | null;
  meta?: string;
  empty?: string;
}) {
  return (
    <div className="participant-panel">
      <span className="avatar">
        {user ? <UserRound size={18} /> : <Clock3 size={18} />}
      </span>
      <div>
        <small>{title}</small>
        <strong>{user ? fullName(user) : empty}</strong>
        {meta && <span>{meta}</span>}
      </div>
    </div>
  );
}

export default App;
