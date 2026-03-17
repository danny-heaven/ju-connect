import React from 'react';
import { Tabs } from 'expo-router';
import { Platform, StyleSheet, View, Dimensions } from 'react-native';
import { Feather } from '@expo/vector-icons'; // Slimmer, more "technical" icon set
import { BlurView } from 'expo-blur';

const { width } = Dimensions.get('window');

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: { display: 'none' },
      }}
    >
      
    </Tabs>
  );
}

// Custom Icon component for architectural detail
const TabIcon = ({ iconName, focused, color }) => (
  <View style={styles.iconContainer}>
    <Feather name={iconName} size={22} color={color} />
    {/* Structural Indicator: A thin line that appears below active items */}
    {focused && <View style={styles.activeIndicator} />}
  </View>
);

const styles = StyleSheet.create({
  tabBar: {
    position: 'absolute',
    borderTopWidth: 0,
    elevation: 0,
    zIndex: 10,
    height: 70,
    bottom: 10, // Keep the bar anchored just above the safe area
    left: 16,
    right: 16,
    backgroundColor: 'transparent',
  },
  tabBarContainer: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 24,
    overflow: 'hidden', // Clips the blur to the border radius
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.5)', // Subtle "structural" outline
  },
  blurBackground: {
    flex: 1,
  },
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    top: Platform.OS === 'ios' ? 15 : 0,
  },
  activeIndicator: {
    position: 'absolute',
    bottom: -10,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#000', // A small "dot" anchor point
  },
});