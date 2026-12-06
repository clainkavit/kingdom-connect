import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { Animated, PanResponder, Platform, Pressable, Text, View } from "react-native";
import { useReducedMotion } from "./motion";

const REVEAL = 72;

export function SwipeMessageAction({
  open,
  label,
  onOpenChange,
  onDelete,
  children,
}: {
  open: boolean;
  label: string;
  onOpenChange: (open: boolean) => void;
  onDelete: () => void;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const offset = useRef(new Animated.Value(0)).current;
  const start = useRef(0);
  const velocity = useRef(0);
  const wasOpen = useRef(false);
  // Mobile browsers can suppress the click synthesized after a swipe.
  const actionTouch = useRef<{ x: number; y: number } | null>(null);
  const settle = useMemo(
    () => (shown: boolean) => {
      const toValue = shown ? -REVEAL : 0;
      if (reduced) offset.setValue(toValue);
      else {
        Animated.spring(offset, {
          toValue,
          velocity: velocity.current,
          speed: 28,
          bounciness: 0,
          overshootClamping: true,
          useNativeDriver: false,
        }).start();
      }
      velocity.current = 0;
    },
    [offset, reduced],
  );
  useEffect(() => {
    if (wasOpen.current === open) return;
    wasOpen.current = open;
    settle(open);
  }, [open, settle]);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, { dx, dy }) =>
          Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.4 && (open || dx < 0),
        onPanResponderGrant: () => {
          offset.stopAnimation((value) => {
            start.current = value;
          });
        },
        onPanResponderMove: (_, { dx }) => {
          offset.setValue(Math.max(-REVEAL, Math.min(0, start.current + dx)));
        },
        onPanResponderRelease: (_, { dx, vx }) => {
          velocity.current = Math.max(-800, Math.min(800, vx * 1000));
          const shown = vx < -0.45 || (vx <= 0.45 && start.current + dx < -REVEAL / 2);
          if (shown === open) settle(open);
          else onOpenChange(shown);
        },
        onPanResponderTerminate: () => settle(open),
      }),
    [offset, onOpenChange, open, settle],
  );

  return (
    <View className="kc-swipe-message relative min-h-[44px] flex-row justify-end overflow-hidden">
      <View
        pointerEvents={open ? "auto" : "none"}
        className="absolute inset-y-0 right-0 w-[68px] items-center justify-center"
      >
        <Animated.View
          style={{
            width: "100%",
            opacity: offset.interpolate({
              inputRange: [-REVEAL, 0],
              outputRange: [1, 0],
              extrapolate: "clamp",
            }),
          }}
        >
          <Pressable
            role="button"
            aria-label={label}
            onFocus={() => onOpenChange(true)}
            onPress={onDelete}
            onTouchStart={
              Platform.OS === "web"
                ? ({ nativeEvent }) => {
                    const touch = nativeEvent.changedTouches[0];
                    actionTouch.current = touch ? { x: touch.pageX, y: touch.pageY } : null;
                  }
                : undefined
            }
            onTouchCancel={() => {
              actionTouch.current = null;
            }}
            onTouchEnd={
              Platform.OS === "web"
                ? ({ nativeEvent }) => {
                    const origin = actionTouch.current;
                    const touch = nativeEvent.changedTouches[0];
                    actionTouch.current = null;
                    if (
                      origin &&
                      touch &&
                      Math.hypot(touch.pageX - origin.x, touch.pageY - origin.y) < 8
                    ) {
                      onDelete();
                    }
                  }
                : undefined
            }
            className="min-h-[44px] w-full items-center justify-center gap-0.5 rounded-xl bg-bad-soft px-1"
          >
            <Text className="font-figtree-bold text-[11px] text-bad-text">{label}</Text>
          </Pressable>
        </Animated.View>
      </View>
      <Animated.View
        {...pan.panHandlers}
        style={{ maxWidth: "84%", transform: [{ translateX: offset }] }}
      >
        {children}
      </Animated.View>
    </View>
  );
}
