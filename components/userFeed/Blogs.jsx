import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Linking,
  Animated,
  Image,
  Dimensions,
  StatusBar,
  Platform,
  ScrollView
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, Feather, FontAwesome5, MaterialCommunityIcons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';

const { width, height } = Dimensions.get('window');


const AmbientBlob = ({ color, style }) => (
  <View style={[
    {
      position: 'absolute',
      width: width * 0.8,
      height: width * 0.8,
      borderRadius: width * 0.4,
      backgroundColor: color,
      opacity: 0.2, // Slightly higher opacity for vibrancy
      transform: [{ scale: 1.2 }],
    },
    style
  ]} />
);

// 2. Pressable Scale Animation (Tactile feedback)
const ScaleButton = ({ onPress, children, style }) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.96,
      useNativeDriver: true,
      friction: 9,
      tension: 40
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      friction: 9,
      tension: 40
    }).start();
  };

  return (
    <TouchableOpacity
      activeOpacity={1}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
    >
      <Animated.View style={[style, { transform: [{ scale: scaleAnim }] }]}>
        {children}
      </Animated.View>
    </TouchableOpacity>
  );
};

// --- Main Component ---

const Blogs = () => {
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [userName, setUserName] = useState('');

  // Animation Refs
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const imageOpacity = useRef(new Animated.Value(1)).current;

  const openOnBrowser = (link) => {
    Linking.openURL(link);
  };

  // Keep your exact image list
  const slideShowImageList = [
    <Image key={1} source={require('../../assets/images/acadic.png')} style={styles.image} />,
    <Image key={2} source={require('../../assets/images/ailmlab.png')} style={styles.image} />,
    <Image key={3} source={require('../../assets/images/bfo.png')} style={styles.image} />,
    <Image key={4} source={require('../../assets/images/corelogo.png')} style={styles.image} />,
    <Image key={5} source={require('../../assets/images/foreig.webp')} style={styles.image} />,
    <Image key={6} source={require('../../assets/images/htena.webp')} style={styles.image} />,
    <Image key={7} source={require('../../assets/images/tena.webp')} style={styles.image} />,
    <Image key={8} source={require('../../assets/images/toronto.webp')} style={styles.image} />,
    <Image key={9} source={require('../../assets/images/ju.webp')} style={styles.image} />,
    <Image key={10} source={require('../../assets/images/idrc.webp')} style={styles.image} />,
  ];

  useEffect(() => {
    setTimeout(() => setUserName('Explorer'), 800);

    // Entry Animation
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
        easing: Platform.OS === 'ios' ? undefined : undefined,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        friction: 8,
        tension: 40,
        useNativeDriver: true,
      }),
    ]).start();

    // Smoother Crossfade Slideshow Logic
    const interval = setInterval(() => {
      Animated.sequence([
        Animated.timing(imageOpacity, { toValue: 0, duration: 400, useNativeDriver: true }),
      ]).start(() => {
        setCurrentImageIndex((prev) => (prev + 1) % slideShowImageList.length);
        Animated.timing(imageOpacity, { toValue: 1, duration: 400, useNativeDriver: true }).start();
      });
    }, 4000);

    return () => clearInterval(interval);
  }, []);

  return (
    <View style={styles.container}>
      {/* 1. Background Layer */}
      <View style={styles.backgroundLayer}>
        <AmbientBlob color="#1aa4ffff" style={{ top: -50, right: -100 }} />
        <AmbientBlob color="#1aa4ffff" style={{ top: height * 0.4, left: -100 }} />
        <AmbientBlob color="#1aa4ffff" style={{ bottom: -100, right: -50 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >

        {/* 2. Header Section */}
        <Animated.View style={[styles.headerContainer, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          <View>
            <Text style={styles.headerSubtitle}>Welcome back,</Text>
            <Text style={styles.headerTitle}>{userName || 'Guest'}</Text>
          </View>
          <ScaleButton style={styles.iconButton} onPress={() => { }}>
            <Ionicons name="notifications-outline" size={22} color="#1E293B" />
            <View style={styles.notificationDot} />
          </ScaleButton>
        </Animated.View>

        {/* 3. Hero Card (Gradient) */}
        <ScaleButton onPress={() => openOnBrowser('https://haqila.org/#news')}>
          <Animated.View style={[styles.heroCard, { opacity: fadeAnim, transform: [{ scale: fadeAnim }] }]}>
            <LinearGradient
              colors={['#1aa4ffff', '#1aa4ffff', '#1aa4ffff']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroGradient}
            >
              <View style={styles.heroContent}>
                <View style={styles.heroTextContainer}>
                  <View style={styles.newBadge}>
                    <Text style={styles.newBadgeText}>NEW UPDATE</Text>
                  </View>
                  <Text style={styles.heroTitle}>Latest Health Insights</Text>
                  <Text style={styles.heroDescription}>
                    Discover cutting-edge research in AI-driven healthcare.
                  </Text>
                </View>
                <View style={styles.heroIconCircle}>
                  <Feather name="arrow-up-right" size={24} color="#FFF" />
                </View>
              </View>
            </LinearGradient>
          </Animated.View>
        </ScaleButton>

        {/* 4. Partners / Showcase Section (Glassmorphism) */}
        <Animated.View style={[styles.sectionContainer, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Trusted Partners</Text>
            <TouchableOpacity onPress={() => openOnBrowser('https://haqila.org/#our-partners')}>
              <Text style={styles.seeAllText}>See All</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.glassCardContainer}>
            {/* Using BlurView for Glass Effect */}
            <BlurView intensity={30} tint="light" style={styles.glassCard}>
              <Animated.View style={[styles.showcaseImageWrapper, { opacity: imageOpacity }]}>
                {slideShowImageList[currentImageIndex]}
              </Animated.View>

              <View style={styles.showcaseFooter}>
                <View style={styles.partnerInfo}>
                  <MaterialCommunityIcons name="handshake-outline" size={16} color="#64748B" />
                  <Text style={styles.partnerText}>Collaborating for Impact</Text>
                </View>
                {/* Dots */}
                <View style={styles.dotsContainer}>
                  {slideShowImageList.slice(0, 5).map((_, idx) => (
                    <Animated.View
                      key={idx}
                      style={[
                        styles.dot,
                        idx === currentImageIndex % 5 ? styles.activeDot : null
                      ]}
                    />
                  ))}
                </View>
              </View>
            </BlurView>
          </View>
        </Animated.View>

        {/* 5. About Mission (Clean Card) */}
        <Animated.View style={[styles.sectionContainer, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          <Text style={styles.sectionTitle}>Our Mission</Text>

          <View style={styles.missionCard}>
            <View style={styles.missionIconContainer}>
              <FontAwesome5 name="heartbeat" size={24} color="#1aa4ffff" />
            </View>
            <Text style={styles.missionText}>
              We are dedicated to transforming community health through <Text style={{ fontWeight: '700', color: '#1aa4ffff' }}>Artificial Intelligence</Text> and data-driven solutions.
            </Text>

            <ScaleButton
              style={styles.secondaryButton}
              onPress={() => openOnBrowser('https://haqila.org')}
            >
              <Text style={styles.secondaryButtonText}>Explore Our Work</Text>
              <Feather name="chevron-right" size={16} color="#1aa4ffff" />
            </ScaleButton>
          </View>
        </Animated.View>

        {/* Bottom Spacer */}
        <View style={{ height: 100 }} />

      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC', // Slate 50
  },
  backgroundLayer: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
    zIndex: -1,
  },
  scrollContent: {
    paddingTop: Platform.OS === 'android' ? 20 : 60, // Adjust based on your header logic
    paddingHorizontal: 20,
  },

  // Header
  headerContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
    marginTop: 10,
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '500',
    marginBottom: 2,
  },
  headerTitle: {
    fontSize: 26,
    color: '#0F172A', // Slate 900
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  notificationDot: {
    position: 'absolute',
    top: 10,
    right: 12,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
    borderWidth: 1.5,
    borderColor: '#FFF',
  },

  // Hero Card
  heroCard: {
    borderRadius: 24,
    marginBottom: 32,
    shadowColor: "#1aa4ffff",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  heroGradient: {
    borderRadius: 24,
    padding: 24,
    height: 180,
  },
  heroContent: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  heroTextContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  newBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: 'flex-start',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  newBadgeText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#FFF',
    marginBottom: 8,
    lineHeight: 28,
  },
  heroDescription: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.9)',
    lineHeight: 18,
  },
  heroIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 16,
    alignSelf: 'flex-start',
  },

  // Section Headers
  sectionContainer: {
    marginBottom: 28,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 12, // Default margin for sections without header row
  },
  seeAllText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1aa4ffff',
  },

  // Glass Card (Partners)
  glassCardContainer: {
    borderRadius: 24,
    overflow: 'hidden',
    // Shadow for the container
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 4,
    backgroundColor: '#fff', // Fallback
  },
  glassCard: {
    padding: 20,
    backgroundColor: 'rgba(255,255,255,0.7)', // Semi-transparent white
    alignItems: 'center',
  },
  showcaseImageWrapper: {
    width: '100%',
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  image: {
    width: '90%',
    height: '100%',
    resizeMode: 'contain',
  },
  showcaseFooter: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.05)',
    paddingTop: 16,
  },
  partnerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  partnerText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  dotsContainer: {
    flexDirection: 'row',
    gap: 4,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
  },
  activeDot: {
    backgroundColor: '#1aa4ffff',
    width: 12,
  },

  // Mission Card
  missionCard: {
    backgroundColor: '#FFF',
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 2,
  },
  missionIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(26, 164, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  missionText: {
    fontSize: 15,
    lineHeight: 24,
    color: '#475569',
    marginBottom: 20,
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1aa4ffff',
    marginRight: 8,
  },
});

export default Blogs;