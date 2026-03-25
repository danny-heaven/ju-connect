import React, { useState, useEffect, useMemo } from 'react';
import { 
  Text, View, TouchableOpacity, StyleSheet, Dimensions, 
  StatusBar, FlatList, Image, RefreshControl, 
  ActivityIndicator, ScrollView, TextInput, Modal, SafeAreaView, Animated,
  Alert // Import Alert for feedback
} from 'react-native';
import { supabase } from '../../app/supa/supabase-client';
import Ionicons from '@expo/vector-icons/Ionicons';
// --- NEW IMPORTS FOR ZOOM & DOWNLOAD ---
import ImageZoom from 'react-native-image-pan-zoom';
import * as FileSystem from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';

const { width, height } = Dimensions.get('window'); // Get height for zoom component

// --- BRAND COLOR PALETTE ---
const COLORS = {
  juBlue: '#094697',
  juGreen: '#49A945',
  juOrange: '#49A945',
  vibrantBlue: '#0794EC',
  vibrantGreen: '#37A83E',
  bgLight: '#F8FAFC',
  white: '#FFFFFF',
  textMain: '#1E293B',
  textMuted: '#64748B'
};

// --- COMPONENTS ---

const CategoryBadge = ({ category }) => {
  const getStyle = () => {
    switch(category?.toLowerCase()) {
      case 'academic': return { bg: '#E1F5FE', text: COLORS.juBlue };
      case 'events': return { bg: '#E8F5E9', text: COLORS.juGreen };
      case 'emergencies': return { bg: '#FFF3E0', text: COLORS.juOrange };
      default: return { bg: '#F1F5F9', text: COLORS.textMuted };
    }
  };
  const theme = getStyle();
  return (
    <View style={[styles.badge, { backgroundColor: theme.bg }]}>
      <Text style={[styles.badgeText, { color: theme.text }]}>{category?.toUpperCase() || 'GENERAL'}</Text>
    </View>
  );
};

const ImageCarousel = ({ item, onImagePress }) => {
  // Collect all valid images from the schema
  const images = [
    item.image_url, 
    item.image2_url, 
    item.image3_url, 
    item.image4_url, 
    item.image5_url
  ].filter(url => url !== null && url !== '');

  const [activeIndex, setActiveIndex] = useState(0);

  if (images.length === 0) return null;

  return (
    <View style={styles.carouselContainer}>
      <FlatList
        data={images}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => {
          const index = Math.round(e.nativeEvent.contentOffset.x / (width - 40));
          setActiveIndex(index);
        }}
        renderItem={({ item: uri }) => (
          <TouchableOpacity 
            activeOpacity={0.9} 
            onPress={() => onImagePress(uri)}
            style={styles.carouselItem}
          >
            <Image source={{ uri }} style={styles.carouselImage} resizeMode="cover" />
            <View style={styles.imgCounter}>
              <Text style={styles.counterText}>{activeIndex + 1} / {images.length}</Text>
            </View>
          </TouchableOpacity>
        )}
        keyExtractor={(uri, index) => index.toString()}
      />
      {images.length > 1 && (
        <View style={styles.dotContainer}>
          {images.map((_, i) => (
            <View key={i} style={[styles.dot, i === activeIndex ? styles.activeDot : null]} />
          ))}
        </View>
      )}
    </View>
  );
};

export default function HomeFeed() {
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [selectedPost, setSelectedPost] = useState(null); 
  const [fullViewImage, setFullViewImage] = useState(null);
  const [downloading, setDownloading] = useState(false); // State for download loading

  useEffect(() => {
    // 1. Fetch initial data on mount
    fetchAnnouncements();

    // 2. Set up Supabase Realtime Subscription
    const announcementsSubscription = supabase
      .channel('public:announcements') // Unique channel name
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'announcements' },
        (payload) => {
          console.log('Real-time update received:', payload);
          // Re-fetch to guarantee joined profile data and precise sorting are maintained
          fetchAnnouncements();
        }
      )
      .subscribe();

    // 3. Cleanup subscription on component unmount to prevent memory leaks
    return () => {
      supabase.removeChannel(announcementsSubscription);
    };
  }, []);

  const fetchAnnouncements = async () => {
    // Only show refreshing spinner if it's a pull-to-refresh, not a background realtime update
    if (announcements.length === 0) setLoading(true); 
    
    const { data, error } = await supabase
      .from('announcements')
      .select(`*, profiles ( full_name, avatar_url )`)
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false });

    if (!error) {
      setAnnouncements(data);
    } else {
      console.error("Error fetching announcements:", error);
    }
    
    setLoading(false);
    setRefreshing(false);
  };

  // --- NEW DOWNLOAD FUNCTION ---
  const downloadImage = async (uri) => {
    setDownloading(true);
    try {
      // 1. Request Media Library Permissions
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Sorry, we need camera roll permissions to download images.');
        setDownloading(false);
        return;
      }

      // 2. Create a file name and path
      const fileUri = FileSystem.documentDirectory + uri.substring(uri.lastIndexOf('/') + 1);

      // 3. Download the file
      const downloadResult = await FileSystem.downloadAsync(uri, fileUri);

      // 4. Save to Media Library (Camera Roll)
      const asset = await MediaLibrary.createAssetAsync(downloadResult.uri);
      const album = await MediaLibrary.getAlbumAsync('JUConnect Downloads');
      if (album == null) {
        await MediaLibrary.createAlbumAsync('JUConnect Downloads', asset, false);
      } else {
        await MediaLibrary.addAssetsToAlbumAsync([asset], album, false);
      }

      Alert.alert('Success', 'Image downloaded successfully to your gallery.');
    } catch (error) {
      console.error('Error downloading image:', error);
      Alert.alert('Error', 'Failed to download image. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  const filteredData = useMemo(() => {
    return announcements.filter(item => {
      const titleMatch = item.title?.toLowerCase().includes(searchQuery.toLowerCase());
      const categoryMatch = item.category?.toLowerCase().includes(searchQuery.toLowerCase());
      return titleMatch || categoryMatch;
    });
  }, [announcements, searchQuery]);

  const renderItem = ({ item }) => (
    <View style={styles.postCard}>
      {item.is_pinned && (
        <View style={styles.pinnedLabel}>
          <Ionicons name="pin" size={12} color={COLORS.juOrange} />
          <Text style={styles.pinnedText}>PINNED</Text>
        </View>
      )}
      
      <View style={styles.cardHeader}>
        <CategoryBadge category={item.category} />
        <Text style={styles.dateText}>{new Date(item.created_at).toLocaleDateString()}</Text>
      </View>

      <TouchableOpacity onPress={() => setSelectedPost(item)}>
        <Text style={styles.postTitle}>{item.title}</Text>
        <Text style={styles.postExcerpt} numberOfLines={2}>{item.content}</Text>
      </TouchableOpacity>

      <ImageCarousel item={item} onImagePress={(uri) => setFullViewImage(uri)} />

      <View style={styles.cardFooter}>
        <View style={styles.authorGroup}>
           <Text style={styles.authorName}>{item.profiles?.full_name || 'JU Staff'}</Text>
        </View>
        <TouchableOpacity style={styles.readMoreBtn} onPress={() => setSelectedPost(item)}>
          <Text style={styles.readMoreText}>Read Full</Text>
          <Ionicons name="arrow-forward" size={14} color={COLORS.juBlue} />
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      
      {/* HEADER SECTION */}
      <View style={styles.headerContainer}>
        <SafeAreaView>
          <View style={styles.headerContent}>
            {!isSearching ? (
              <>
                <View>
                  <Text style={styles.brandTitle}>JU <Text style={{color: COLORS.juOrange}}>CONNECT</Text></Text>
                  <Text style={styles.brandSub}>OFFICIAL ANNOUNCEMENTS</Text>
                </View>
                <TouchableOpacity style={styles.iconCircle} onPress={() => setIsSearching(true)}>
                  <Ionicons name="search" size={20} color={COLORS.white} />
                </TouchableOpacity>
              </>
            ) : (
              <View style={styles.searchBar}>
                <Ionicons name="search" size={20} color={COLORS.textMuted} />
                <TextInput 
                  autoFocus 
                  placeholder="Search announcements..." 
                  style={styles.searchInput}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                />
                <TouchableOpacity onPress={() => {setIsSearching(false); setSearchQuery('');}}>
                  <Ionicons name="close-circle" size={22} color={COLORS.textMuted} />
                </TouchableOpacity>
              </View>
            )}
          </View>
        </SafeAreaView>
      </View>

      {loading && announcements.length === 0 ? (
        <ActivityIndicator size="large" color={COLORS.juBlue} style={{ marginTop: 50 }} />
      ) : (
        <FlatList
          data={filteredData}
          renderItem={renderItem}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.listPadding}
          refreshControl={
            <RefreshControl 
              refreshing={refreshing} 
              onRefresh={() => {
                setRefreshing(true);
                fetchAnnouncements();
              }} 
              tintColor={COLORS.juBlue} 
            />
          }
        />
      )}

      {/* --- UPDATED FULL IMAGE MODAL WITH ZOOM & DOWNLOAD --- */}
      <Modal visible={!!fullViewImage} transparent={true} animationType="fade">
        <View style={styles.fullViewOverlay}>
          {/* Header over image */}
          <SafeAreaView style={styles.fullViewHeader}>
            <TouchableOpacity style={styles.fullViewIcon} onPress={() => setFullViewImage(null)}>
              <Ionicons name="close" size={30} color="white" />
            </TouchableOpacity>
            
            {downloading ? (
                <ActivityIndicator size="small" color="white" style={styles.fullViewIcon} />
            ) : (
                <TouchableOpacity style={styles.fullViewIcon} onPress={() => downloadImage(fullViewImage)}>
                  <Ionicons name="download-outline" size={26} color="white" />
                </TouchableOpacity>
            )}
          </SafeAreaView>
          
          {/* Zoomable Image Container */}
          <View style={styles.zoomContainer}>
            <ImageZoom 
                cropWidth={width}
                cropHeight={height} 
                imageWidth={width}
                imageHeight={height * 0.8} // Adjust image height relative to screen
                minScale={1}
                maxScale={3}
                enableSwipeDown={true}
                onSwipeDown={() => setFullViewImage(null)} // Close on swipe down
            >
              <Image source={{ uri: fullViewImage }} style={styles.fullImage} resizeMode="contain" />
            </ImageZoom>
          </View>
        </View>
      </Modal>

      {/* DETAIL MODAL */}
      <Modal visible={!!selectedPost} animationType="slide" presentationStyle="pageSheet">
        {selectedPost && (
          <ScrollView style={styles.detailContainer}>
            <View style={styles.detailHeader}>
              <TouchableOpacity onPress={() => setSelectedPost(null)}>
                <Ionicons name="chevron-down" size={30} color={COLORS.textMain} />
              </TouchableOpacity>
              <CategoryBadge category={selectedPost.category} />
            </View>
            <View style={styles.detailBody}>
              <Text style={styles.detailTitle}>{selectedPost.title}</Text>
              <Text style={styles.detailDate}>Posted on {new Date(selectedPost.created_at).toLocaleDateString()}</Text>
              
              <ImageCarousel item={selectedPost} onImagePress={(uri) => setFullViewImage(uri)} />

              <Text style={styles.detailContent}>{selectedPost.content}</Text>
              <View style={styles.authorCard}>
                <Text style={styles.authorLabel}>PUBLISHED BY</Text>
                <Text style={styles.authorNameLarge}>{selectedPost.profiles?.full_name || 'JU Staff'}</Text>
              </View>
            </View>
          </ScrollView>
        )}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgLight },
  headerContainer: { backgroundColor: COLORS.juBlue, paddingBottom: 15, borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  headerContent: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 10 },
  brandTitle: { color: COLORS.white, fontSize: 22, fontWeight: '900' },
  brandSub: { color: 'rgba(255,255,255,0.7)', fontSize: 10, fontWeight: 'bold', letterSpacing: 1 },
  iconCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center' },
  
  searchBar: { flex: 1, flexDirection: 'row', backgroundColor: COLORS.white, borderRadius: 25, paddingHorizontal: 15, height: 45, alignItems: 'center' },
  searchInput: { flex: 1, marginLeft: 10, fontSize: 16, color: COLORS.textMain },

  listPadding: { padding: 15, paddingBottom: 100 },
  postCard: { backgroundColor: COLORS.white, borderRadius: 16, padding: 15, marginBottom: 20, elevation: 3, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  pinnedLabel: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  pinnedText: { fontSize: 10, fontWeight: 'bold', color: COLORS.juOrange, marginLeft: 4 },
  
  dateText: { fontSize: 12, color: COLORS.textMuted },
  postTitle: { fontSize: 18, fontWeight: '800', color: COLORS.textMain, marginBottom: 8 },
  postExcerpt: { fontSize: 14, color: COLORS.textMuted, lineHeight: 20, marginBottom: 15 },

  // Carousel Styles
  carouselContainer: { marginVertical: 10, borderRadius: 12, overflow: 'hidden' },
  carouselItem: { width: width - 70, height: 200, marginRight: 10 },
  carouselImage: { width: '100%', height: '100%', borderRadius: 12 },
  imgCounter: { position: 'absolute', top: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
  counterText: { color: 'white', fontSize: 10, fontWeight: 'bold' },
  dotContainer: { flexDirection: 'row', justifyContent: 'center', marginTop: 10 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#CBD5E1', marginHorizontal: 3 },
  activeDot: { backgroundColor: COLORS.juBlue, width: 15 },

  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 12 },
  authorGroup: { flexDirection: 'row', alignItems: 'center' },
  avatarMini: { width: 24, height: 24, borderRadius: 12, backgroundColor: COLORS.juGreen, justifyContent: 'center', alignItems: 'center', marginRight: 8 },
  avatarLetter: { color: 'white', fontSize: 12, fontWeight: 'bold' },
  authorName: { fontSize: 12, fontWeight: '600', color: COLORS.textMain },
  readMoreBtn: { flexDirection: 'row', alignItems: 'center' },
  readMoreText: { color: COLORS.juBlue, fontWeight: 'bold', fontSize: 12, marginRight: 5 },

  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  badgeText: { fontSize: 10, fontWeight: '800' },

  // --- UPDATED FULL IMAGE STYLES ---
  fullViewOverlay: { flex: 1, backgroundColor: 'black' },
  fullViewHeader: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center',
    paddingHorizontal: 20,
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 100, // Ensure header is above zoom container
    backgroundColor: 'rgba(0,0,0,0.3)', // Slight background for visibility
    height: 80, // Explicit header height
  },
  fullViewIcon: {
    padding: 10,
  },
  zoomContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 80, // Push image below header
  },
  fullImage: { width: '100%', height: '100%' },

  detailContainer: { flex: 1, backgroundColor: COLORS.white },
  detailHeader: { flexDirection: 'row', justifyContent: 'space-between', padding: 20, alignItems: 'center' },
  detailBody: { padding: 20 },
  detailTitle: { fontSize: 26, fontWeight: '900', color: COLORS.textMain, marginBottom: 10 },
  detailDate: { fontSize: 14, color: COLORS.textMuted, marginBottom: 20 },
  detailContent: { fontSize: 16, color: COLORS.textMain, lineHeight: 26, marginTop: 20 },
  authorCard: { marginTop: 30, padding: 20, backgroundColor: COLORS.bgLight, borderRadius: 12 },
  authorLabel: { fontSize: 10, color: COLORS.textMuted, fontWeight: 'bold', letterSpacing: 1 },
  authorNameLarge: { fontSize: 18, fontWeight: '800', color: COLORS.juBlue, marginTop: 4 }    
});