import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { CartItem } from "../types/models";

const CART_KEY = "riffrecords_cart";

function readCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
  } catch {
    return [];
  }
}

export interface AddCartProduct {
  productId: string;
  albumTitle: string;
  price: number;
  image: string;
}

interface CartContextValue {
  items: CartItem[];
  cartCount: number;
  cartTotal: number;
  justAddedIds: Set<string>;
  addToCart: (product: AddCartProduct) => void;
  removeFromCart: (productId: string) => void;
  updateQty: (productId: string, qty: number) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => readCart());
  const [justAddedIds, setJustAddedIds] = useState<Set<string>>(() => new Set());
  const timersRef = useRef<Map<string, number>>(new Map());

  const persist = useCallback((next: CartItem[]) => {
    setItems(next);
    localStorage.setItem(CART_KEY, JSON.stringify(next));
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === CART_KEY) {
        setItems(readCart());
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const flashAdded = useCallback((productId: string) => {
    const existingTimer = timersRef.current.get(productId);
    if (existingTimer) window.clearTimeout(existingTimer);

    setJustAddedIds((prev) => {
      const next = new Set(prev);
      next.add(productId);
      return next;
    });

    const timerId = window.setTimeout(() => {
      timersRef.current.delete(productId);
      setJustAddedIds((prev) => {
        const next = new Set(prev);
        next.delete(productId);
        return next;
      });
    }, 900);

    timersRef.current.set(productId, timerId);
  }, []);

  const addToCart = useCallback(
    (product: AddCartProduct) => {
      setItems((prev) => {
        const existing = prev.find((item) => item.productId === product.productId);
        const next = existing
          ? prev.map((item) =>
              item.productId === product.productId ? { ...item, qty: item.qty + 1 } : item
            )
          : [...prev, { ...product, qty: 1 }];
        localStorage.setItem(CART_KEY, JSON.stringify(next));
        return next;
      });
      flashAdded(product.productId);
    },
    [flashAdded]
  );

  const removeFromCart = useCallback(
    (productId: string) => {
      setItems((prev) => {
        const next = prev.filter((item) => item.productId !== productId);
        localStorage.setItem(CART_KEY, JSON.stringify(next));
        return next;
      });
    },
    []
  );

  const updateQty = useCallback((productId: string, qty: number) => {
    const safeQty = Math.max(1, Number.isFinite(qty) ? Math.floor(qty) : 1);
    setItems((prev) => {
      const next = prev.map((item) =>
        item.productId === productId ? { ...item, qty: safeQty } : item
      );
      localStorage.setItem(CART_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const clearCart = useCallback(() => {
    persist([]);
  }, [persist]);

  const cartCount = useMemo(
    () => items.reduce((sum, item) => sum + item.qty, 0),
    [items]
  );

  const cartTotal = useMemo(
    () => items.reduce((sum, item) => sum + item.price * item.qty, 0),
    [items]
  );

  return (
    <CartContext.Provider
      value={{
        items,
        cartCount,
        cartTotal,
        justAddedIds,
        addToCart,
        removeFromCart,
        updateQty,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
