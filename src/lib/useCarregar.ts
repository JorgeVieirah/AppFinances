import { useCallback, useEffect, useRef, useState } from 'react';
import { mensagemErro } from './api';
import { useApp } from './AppContext';

/** Carrega dados assíncronos e recarrega quando `deps` ou a versão global mudam */
export function useCarregar<T>(fn: () => Promise<T>, deps: unknown[]) {
  const { versao } = useApp();
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(true);
  const ultima = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const f = useCallback(fn, deps);

  const recarregar = useCallback(async () => {
    const id = ++ultima.current;
    setCarregando(true);
    try {
      const d = await f();
      if (id === ultima.current) { setDados(d); setErro(''); }
    } catch (e) {
      if (id === ultima.current) setErro(mensagemErro(e));
    } finally {
      if (id === ultima.current) setCarregando(false);
    }
  }, [f]);

  useEffect(() => { recarregar(); }, [recarregar, versao]);
  return { dados, erro, carregando, recarregar, setDados };
}
