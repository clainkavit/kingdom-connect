import { Children, type ReactNode } from "react";
import { View } from "react-native";

export type HomeCardLayoutProps = { children: ReactNode };

export function HomeCardLayout({ children }: HomeCardLayoutProps) {
  const cards = Children.toArray(children);
  return (
    <View className="gap-4">
      {cards
        .filter((_, index) => index % 2 === 0)
        .map((card, index) => (
          <View key={index} className="flex-row items-start gap-4">
            <View className="min-w-0 flex-1">{card}</View>
            {cards[index * 2 + 1] ? (
              <View className="min-w-0 flex-1">{cards[index * 2 + 1]}</View>
            ) : null}
          </View>
        ))}
    </View>
  );
}
