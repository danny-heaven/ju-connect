import React from 'react';
import { View, Animated, StyleSheet, Dimensions } from 'react-native';

const LoadingPlaceholder = () => {
  const animatedValue = new Animated.Value(0);

  React.useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(animatedValue, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(animatedValue, {
          toValue: 0,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  const opacity = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.7],
  });

  return (
    <View style={styles.container}>
    
      {[1, 2, 3].map((item) => (
        <View key={item} style={styles.cardContainer}>
          <View style={styles.header}>
            <Animated.View style={[styles.avatar, { opacity }]} />
            <View style={styles.headerText}>
              <Animated.View style={[styles.namePlaceholder, { opacity }]} />
              <Animated.View style={[styles.timePlaceholder, { opacity }]} />
            </View>
          </View>
          <Animated.View style={[styles.contentPlaceholder, { opacity }]} />
        </View>
      ))}
    </View>
  );
};

const { width } = Dimensions.get('window');

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    padding: 16,
  },
  cardContainer: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#e0e0e0',
    marginRight: 12,
  },
  headerText: {
    flex: 1,
  },
  namePlaceholder: {
    height: 14,
    width: width * 0.4,
    backgroundColor: '#e0e0e0',
    borderRadius: 4,
    marginBottom: 8,
  },
  timePlaceholder: {
    height: 12,
    width: width * 0.2,
    backgroundColor: '#e0e0e0',
    borderRadius: 4,
  },
  contentPlaceholder: {
    height: 120,
    backgroundColor: '#e0e0e0',
    borderRadius: 8,
  },
});

export default LoadingPlaceholder;