import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, View } from "react-native";

/** How long things take to come in and go out, in milliseconds. */
export const ENTER_MS = 200;
export const EXIT_MS = 140;

const native = Platform.OS !== "web";

/** True when the phone or computer is set to reduce motion; every animation here is skipped then. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then(
      (on) => live && setReduced(on),
      () => undefined,
    );
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", setReduced);
    return () => {
      live = false;
      sub?.remove?.();
    };
  }, []);
  return reduced;
}

type From = "fade" | "above" | "below";

const offset: Record<From, number> = { fade: 0, above: -6, below: 16 };

/**
 * Shows its children with a short fade and slide while `show` is true, and plays the same in reverse before
 * taking them away. While leaving it is hidden from screen readers and takes no taps. `style` places the
 * moving layer; `className` styles the content inside it.
 */
export function Reveal({
  show = true,
  from = "fade",
  className,
  style,
  onGone,
  children,
  ...rest
}: {
  show?: boolean;
  from?: From;
  onGone?: () => void;
  className?: string;
  style?: object;
  children: React.ReactNode;
} & Record<string, unknown>) {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(show && !reduced ? 0 : 1)).current;
  const [mounted, setMounted] = useState(show);
  const present = useRef(show);

  useEffect(() => {
    const finish = () => {
      if (!present.current) return;
      present.current = false;
      setMounted(false);
      onGone?.();
    };
    if (show) {
      present.current = true;
      setMounted(true);
    }
    if (reduced) {
      progress.setValue(show ? 1 : 0);
      if (!show) finish();
      return;
    }
    const run = Animated.timing(progress, {
      toValue: show ? 1 : 0,
      duration: show ? ENTER_MS : EXIT_MS,
      easing: show ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: native,
    });
    run.start(({ finished }) => {
      if (finished && !show) finish();
    });
    return () => run.stop();
  }, [show, reduced, progress]);

  if (!mounted) return null;
  const leaving = !show;
  return (
    <Animated.View
      {...rest}
      aria-hidden={leaving || undefined}
      pointerEvents={leaving ? "none" : undefined}
      style={[
        style,
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [offset[from], 0],
              }),
            },
          ],
        },
      ]}
    >
      <View className={className}>{children}</View>
    </Animated.View>
  );
}

/** Fades its children in again each time `value` changes, such as the page address or the chosen tab, without rebuilding them. */
export function EnterOnChange({
  value,
  className,
  children,
}: {
  value: unknown;
  className?: string;
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduced) return;
    progress.setValue(0);
    const run = Animated.timing(progress, {
      toValue: 1,
      duration: ENTER_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: native,
    });
    run.start();
    return () => run.stop();
  }, [value, reduced, progress]);
  return (
    <Animated.View
      style={{
        opacity: progress,
        transform: [
          { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [4, 0] }) },
        ],
      }}
    >
      <View className={className}>{children}</View>
    </Animated.View>
  );
}

/** The two beats of a highlight moving between tabs: it stretches over both, then settles on the new one. */
export const STRETCH_MS = 150;
export const SETTLE_MS = 340;
export const POP_MS = 420;

type Slot = { x: number; y: number; width: number; height: number };

/**
 * One highlight shared by a row of tabs. When `index` changes it stretches from the old tab to the new one,
 * then springs onto the new one with a small overshoot. Give each tab `onSlotLayout(i)` and draw the highlight
 * with `thumbStyle` behind them; until every tab has been measured `ready` is false and the tab should draw its
 * own background. An index of -1 hides it.
 */
export function useSlidingThumb(index: number, count: number) {
  const reduced = useReducedMotion();
  const slots = useRef<(Slot | undefined)[]>([]);
  const left = useRef(new Animated.Value(0)).current;
  const width = useRef(new Animated.Value(0)).current;
  const squash = useRef(new Animated.Value(1)).current;
  const [frame, setFrame] = useState<{ y: number; height: number } | null>(null);
  const shown = useRef(-1);
  const running = useRef<Animated.CompositeAnimation | null>(null);

  const place = (i: number) => {
    const slot = slots.current[i];
    if (!slot) return;
    running.current?.stop();
    left.setValue(slot.x);
    width.setValue(slot.width);
    squash.setValue(1);
    shown.current = i;
  };

  const onSlotLayout = (i: number) => (e: { nativeEvent: { layout: Slot } }) => {
    const { x, y, width: w, height } = e.nativeEvent.layout;
    slots.current[i] = { x, y, width: w, height };
    const all = slots.current.filter(Boolean).length === count;
    if (!all) return;
    setFrame((f) => (f && f.y === y && f.height === height ? f : { y, height }));
    if (i === index || shown.current < 0) place(index);
  };

  useEffect(() => {
    const from = slots.current[shown.current];
    const to = slots.current[index];
    if (!to || !frame) return;
    if (reduced || !from || shown.current === index) {
      place(index);
      return;
    }
    const start = Math.min(from.x, to.x);
    const end = Math.max(from.x + from.width, to.x + to.width);
    const stretch = {
      duration: STRETCH_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    };
    const settle = {
      duration: SETTLE_MS,
      easing: Easing.bezier(0.34, 1.5, 0.5, 1),
      useNativeDriver: false,
    };
    shown.current = index;
    const run = Animated.sequence([
      Animated.parallel([
        Animated.timing(left, { ...stretch, toValue: start }),
        Animated.timing(width, { ...stretch, toValue: end - start }),
        Animated.timing(squash, { ...stretch, toValue: 0.9 }),
      ]),
      Animated.parallel([
        Animated.timing(left, { ...settle, toValue: to.x }),
        Animated.timing(width, { ...settle, toValue: to.width }),
        Animated.timing(squash, { ...settle, toValue: 1 }),
      ]),
    ]);
    running.current?.stop();
    running.current = run;
    run.start();
    return () => run.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, reduced, frame]);

  const ready = frame !== null && index >= 0;
  const thumbStyle = {
    position: "absolute" as const,
    top: frame?.y ?? 0,
    height: frame?.height ?? 0,
    left,
    width,
    opacity: ready ? 1 : 0,
    transform: [{ scaleY: squash }],
  };
  return { onSlotLayout, thumbStyle, ready };
}

/** A small press-in and bounce when `active` turns on, for the icon or label of the tab just chosen. */
export function usePop(active: boolean, { low = 0.8, high = 1.16, lift = 3 } = {}) {
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const was = useRef(active);
  useEffect(() => {
    const turnedOn = active && !was.current;
    was.current = active;
    if (!turnedOn || reduced) return;
    const step = (toValue: number, share: number, easing: (t: number) => number) =>
      Animated.timing(scale, {
        toValue,
        duration: POP_MS * share,
        easing,
        useNativeDriver: native,
      });
    const run = Animated.sequence([
      step(low, 0.28, Easing.out(Easing.quad)),
      step(high, 0.34, Easing.out(Easing.cubic)),
      step(1, 0.38, Easing.inOut(Easing.quad)),
    ]);
    run.start();
    return () => run.stop();
  }, [active, reduced, scale, low, high]);
  return {
    transform: [
      { scale },
      {
        translateY: scale.interpolate({
          inputRange: [low, 1, high],
          outputRange: [lift / 3, 0, -lift],
        }),
      },
    ],
  };
}
