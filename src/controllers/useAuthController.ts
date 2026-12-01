import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Usuario } from '../types';
import { api, setSessionExpiredHandler } from '../api';

interface AuthControllerResult {
  isLogged: boolean;
  authReady: boolean;
  isSubmitting: boolean;
  currentUser: Usuario;
  loginUserDui: string;
  loginPassword: string;
  loginError: string;
  setLoginUserDui: (value: string) => void;
  setLoginPassword: (value: string) => void;
  handleLogin: (event: FormEvent<HTMLFormElement>) => void;
  handleLogout: () => void;
  updateCurrentUser: (user: Usuario) => void;
}

const emptyUser: Usuario = { id: '', nombre: '', dui: '', telefono: '', correo: '', cargo: 'Recepcionista', sueldoBase: 0, porcentajeGanancia: 0, fechaContratacion: '', tieneLicencia: false, frecuenciaPago: 'Mensual' };

export function useAuthController(): AuthControllerResult {
  const [isLogged, setIsLogged] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currentUser, setCurrentUser] = useState<Usuario>(emptyUser);
  const [loginUserDui, setLoginUserDui] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const endSession = useCallback((message = '') => {
    setIsLogged(false);
    setCurrentUser(emptyUser);
    setLoginError(message);
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => endSession('Su sesión expiró. Inicie sesión nuevamente.'));
    // Al recargar la página se intenta recuperar la sesión con la cookie segura del servidor.
    void api.restoreSession()
      .then((user) => { if (user) { setCurrentUser(user); setIsLogged(true); } })
      .finally(() => setAuthReady(true));
    return () => setSessionExpiredHandler(null);
  }, [endSession]);

  const handleLogin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    void api.login(loginUserDui.trim(), loginPassword)
      .then((user) => { setCurrentUser(user); setIsLogged(true); setLoginError(''); setLoginPassword(''); })
      .catch((error: Error) => setLoginError(error.message))
      .finally(() => setIsSubmitting(false));
  };

  const handleLogout = () => { void api.logout().finally(() => endSession()); };

  return {
    isLogged,
    authReady,
    isSubmitting,
    currentUser,
    loginUserDui,
    loginPassword,
    loginError,
    setLoginUserDui,
    setLoginPassword,
    handleLogin,
    handleLogout,
    updateCurrentUser: setCurrentUser,
  };
}
