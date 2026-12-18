import { colors } from '@/utils/theme';
import { MaterialIcons } from '@expo/vector-icons';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useEffect, useState } from 'react';

export type TabName = 'Chats' | 'Calls' | 'People' | 'Settings';

const tabs: { label: TabName; icon: keyof typeof MaterialIcons.glyphMap }[] = [
  { label: 'Chats', icon: 'chat-bubble-outline' },
  { label: 'Calls', icon: 'call' },
  { label: 'People', icon: 'people-outline' },
  { label: 'Settings', icon: 'settings' },
];

type BottomTabBarProps = {
  activeTab: TabName;
  onTabChange: (tab: TabName) => void;
  bottomInset: number;
};

type TabButtonProps = {
  tab: (typeof tabs)[number];
  selected: boolean;
  onPress: () => void;
};

function TabButton({ tab, selected, onPress }: TabButtonProps) {
  const [selection] = useState(() => new Animated.Value(selected ? 1 : 0));

  useEffect(() => {
    const animation = Animated.spring(selection, {
      toValue: selected ? 1 : 0,
      speed: 20,
      bounciness: 7,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [selected, selection]);

  const backgroundScale = selection.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] });
  const iconScale = selection.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={styles.item}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.activeBackground,
          { opacity: selection, transform: [{ scale: backgroundScale }] },
        ]}
      />
      <Animated.View style={[styles.iconWrap, { transform: [{ scale: iconScale }] }]}>
        <MaterialIcons name={tab.icon} size={21} color={selected ? colors.white : colors.tabInactive} />
        {tab.label === 'Chats' && (
          <View style={[styles.notificationDot, selected && styles.notificationDotActive]} />
        )}
      </Animated.View>
      <Text style={[styles.label, selected && styles.labelActive]}>{tab.label}</Text>
    </Pressable>
  );
}

export function BottomTabBar({ activeTab, onTabChange, bottomInset }: BottomTabBarProps) {
  return (
    <View style={[styles.container, { paddingBottom: Math.max(8, bottomInset) }]}>
      <View style={styles.bar}>
        {tabs.map((tab) => (
          <TabButton
            key={tab.label}
            tab={tab}
            selected={activeTab === tab.label}
            onPress={() => onTabChange(tab.label)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: colors.background, paddingTop: 6 },
  bar: {
    height: 58,
    marginHorizontal: 14,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.tabBorder,
    borderRadius: 22,
    shadowColor: colors.primaryDark,
    shadowOpacity: 0.1,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  item: { flex: 1, height: 50, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 17, overflow: 'hidden' },
  activeBackground: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.primaryDark, borderRadius: 17 },
  iconWrap: { height: 24, minWidth: 26, alignItems: 'center', justifyContent: 'center' },
  notificationDot: { position: 'absolute', top: 0, right: 0, width: 6, height: 6, borderRadius: 3, backgroundColor: colors.coral },
  notificationDotActive: { backgroundColor: colors.white },
  label: { color: colors.tabLabel, fontSize: 10, fontWeight: '500' },
  labelActive: { color: colors.white, fontWeight: '700' },
});
