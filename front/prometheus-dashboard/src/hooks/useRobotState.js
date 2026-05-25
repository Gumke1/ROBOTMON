import { useState, useEffect, useRef } from 'react';

const API_BASE = 'http://localhost:7777';

export function useRobotState() {
  const [state, setState] = useState(null);
  const requestRef = useRef();

  useEffect(() => {
    let isMounted = true;

    const poll = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/state`);
        if (res.ok) {
          const data = await res.json();
          if (isMounted) setState(data);
        }
      } catch (e) {
        // Игнорируем спам в консоль при разрывах связи
      }
      if (isMounted) {
        requestRef.current = setTimeout(poll, 150);
      }
    };

    poll();

    return () => {
      isMounted = false;
      clearTimeout(requestRef.current);
    };
  }, []);

  const sendCommand = (path) => fetch(`${API_BASE}${path}`).catch(() => {});

  return { state, sendCommand };
}