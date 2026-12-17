export interface AppEnv {
  supabaseUrl: string;
  supabaseAnonKey: string;
  turnUrl: string;
  turnUser: string;
  turnCred: string;
  isDemoMode: boolean;
}

export function readAppEnv(raw: Record<string, string | undefined> = import.meta.env): AppEnv {
  const supabaseUrl = (raw.VITE_SUPABASE_URL ?? '').trim();
  const supabaseAnonKey = (raw.VITE_SUPABASE_ANON_KEY ?? '').trim();
  const turnUrl = (raw.VITE_TURN_URL ?? '').trim();
  const turnUser = (raw.VITE_TURN_USER ?? '').trim();
  const turnCred = (raw.VITE_TURN_CRED ?? '').trim();

  return {
    supabaseUrl,
    supabaseAnonKey,
    turnUrl,
    turnUser,
    turnCred,
    isDemoMode: !supabaseUrl || !supabaseAnonKey,
  };
}

export function getRtcConfiguration(env: AppEnv = readAppEnv()): RTCConfiguration {
  const iceServers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

  if (env.turnUrl) {
    const turnServer: RTCIceServer = { urls: env.turnUrl };
    if (env.turnUser) turnServer.username = env.turnUser;
    if (env.turnCred) turnServer.credential = env.turnCred;
    iceServers.push(turnServer);
  }

  return { iceServers };
}
