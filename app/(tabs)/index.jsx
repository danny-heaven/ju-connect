import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Text, View, TouchableOpacity, StyleSheet, Dimensions, 
  StatusBar, FlatList, Image, RefreshControl, 
  ActivityIndicator, ScrollView, TextInput, Modal, SafeAreaView, Animated,
  Alert, Linking 
} from 'react-native';
import { supabase } from '../../app/supa/supabase-client';
import Ionicons from '@expo/vector-icons/Ionicons';
import ImageZoom from 'react-native-image-pan-zoom';
import * as FileSystem from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';

const { width, height } = Dimensions.get('window');

// --- BRAND COLOR PALETTE ---
const COLORS = {
  juBlue: '#094697',
  juGreen: '#094697',
  juOrange: '#094697', 
  vibrantGreen: '#094697',
  bgLight: '#F0F4F8', // Slightly cooler background to make white cards pop more
  white: '#FFFFFF',
  textMain: '#0F172A', // Darker for better contrast
  textMuted: '#64748B'
};

const collegesList = [
  'College of Agriculture and Veterinary Medicine',
  'College of Business & Economics',
  'College of Education and Behavioral Science',
  'College of Law and Governance',
  'College of Natural Sciences',
  'College of Social Sciences and Humanities',
  'Jimma Institute of Technology',
  'Institute of Health',
  'Sport Academy',
  'Agaro Campus',
];

const PAGE_SIZE = 10;

// --- COMPONENTS ---

const CategoryBadge = ({ category }) => {
  const getStyle = () => {
    switch(category?.toLowerCase()) {
      case 'academic': return { bg: 'rgba(9, 70, 151, 0.1)', text: COLORS.juBlue };
      case 'events': return { bg: 'rgba(73, 169, 69, 0.1)', text: COLORS.juGreen };
      case 'emergencies': return { bg: '#FFF0ED', text: '#E11D48' }; // Made emergency actually pop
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

const AnimatedFeedLoader = () => {
  const loaderValues = useRef([
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ]).current;

  useEffect(() => {
    const animations = loaderValues.map((animatedValue, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(index * 150),
          Animated.timing(animatedValue, { toValue: 1, duration: 500, useNativeDriver: true }),
          Animated.timing(animatedValue, { toValue: 0, duration: 500, useNativeDriver: true }),
          Animated.delay(100),
        ])
      )
    );
    animations.forEach(animation => animation.start());
    return () => animations.forEach(animation => animation.stop());
  }, [loaderValues]);

  return (
    <View style={styles.loaderWrapper}>
      <View style={styles.loaderCircles}>
        {loaderValues.map((animatedValue, index) => (
          <Animated.View
            key={index}
            style={[
              styles.loaderDot,
              {
                opacity: animatedValue.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
                transform: [
                  { translateY: animatedValue.interpolate({ inputRange: [0, 1], outputRange: [0, -12] }) },
                  { scale: animatedValue.interpolate({ inputRange: [0, 1], outputRange: [1, 1.3] }) },
                ],
              },
            ]}
          />
        ))}
      </View>
      <Text style={styles.loadingTitle}>Fetching Announcements</Text>
      <Text style={styles.loadingText}>Syncing with servers...</Text>
    </View>
  );
};

const ImageCarousel = ({ item, onImagePress }) => {
  const images = [item.image_url, item.image2_url, item.image3_url, item.image4_url, item.image5_url]
    .filter(url => url !== null && url !== '');

  const [activeIndex, setActiveIndex] = useState(0);
  const [imageSizes, setImageSizes] = useState({});

  useEffect(() => {
    const missingImages = images.filter(uri => !imageSizes[uri]);
    if (missingImages.length === 0) return;

    missingImages.forEach((uri) => {
      Image.getSize(uri, (imgWidth, imgHeight) => {
        setImageSizes(prev => ({ ...prev, [uri]: { width: imgWidth, height: imgHeight } }));
      }, () => {
        setImageSizes(prev => ({ ...prev, [uri]: { width: width - 40, height: 220 } }));
      });
    });
  }, [images, imageSizes]);

  if (images.length === 0) return null;

  return (
    <View style={styles.carouselContainer}>
      <FlatList
        data={images}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={width - 40} // Snaps perfectly to the card width
        onMomentumScrollEnd={(e) => {
          const index = Math.round(e.nativeEvent.contentOffset.x / (width - 40));
          setActiveIndex(index);
        }}
        renderItem={({ item: uri }) => {
          const size = imageSizes[uri];
          const imageWidth = width - 40; // Edge to edge inside the card margin
          const imageHeight = size ? Math.min((imageWidth * size.height) / size.width, height * 0.5) : 220;

          return (
            <TouchableOpacity 
              activeOpacity={0.95} 
              onPress={() => onImagePress(uri)}
              style={[styles.carouselItem, { width: imageWidth, height: imageHeight }]}
            >
              <Image source={{ uri }} style={styles.carouselImage} resizeMode="cover" />
              <View style={styles.imgCounter}>
                <Ionicons name="images-outline" size={12} color="white" style={{marginRight: 4}} />
                <Text style={styles.counterText}>{activeIndex + 1} / {images.length}</Text>
              </View>
            </TouchableOpacity>
          );
        }}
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

const contentLinkRegex = /(https?:\/\/[^\s]+|www\.[^\s]+)/g;

const openAnnouncementLink = async (text) => {
  try {
    const trimmed = text.trim();
    let url = trimmed;

    if (trimmed.startsWith('www.')) {
      url = `https://${trimmed}`;
    }

    const supported = await Linking.canOpenURL(url);
    if (!supported) throw new Error('Unsupported URL');
    await Linking.openURL(url);
  } catch (error) {
    Alert.alert('Unable to open link', 'Please check the URL and try again.');
  }
};

const renderContentWithLinks = (content) => {
  if (!content) return null;

  const segments = [];
  let lastIndex = 0;
  const matches = [...content.matchAll(contentLinkRegex)];

  if (matches.length === 0) {
    return (
      <Text style={styles.detailContent} selectable>
        {content}
      </Text>
    );
  }

  for (const match of matches) {
    const matchText = match[0];
    const index = match.index ?? 0;
    if (index > lastIndex) {
      segments.push({ text: content.slice(lastIndex, index), isLink: false });
    }
    segments.push({ text: matchText, isLink: true });
    lastIndex = index + matchText.length;
  }

  if (lastIndex < content.length) {
    segments.push({ text: content.slice(lastIndex), isLink: false });
  }

  return (
    <Text style={styles.detailContent} selectable>
      {segments.map((segment, index) => (
        segment.isLink ? (
          <Text
            key={`link-${index}`}
            style={styles.linkText}
            selectable={false}
            onPress={() => openAnnouncementLink(segment.text)}
          >
            {segment.text}
          </Text>
        ) : (
          <Text key={`text-${index}`}>{segment.text}</Text>
        )
      ))}
    </Text>
  );
};

export default function HomeFeed() {
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [page, setPage] = useState(0);
  const [fetchError, setFetchError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const searchQueryRef = useRef(searchQuery);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedPost, setSelectedPost] = useState(null); 
  const [fullViewImage, setFullViewImage] = useState(null);
  const [fullImageSize, setFullImageSize] = useState({ width, height: height * 0.8 });
  const [downloading, setDownloading] = useState(false);
  const [filterPresident, setFilterPresident] = useState(false);
  const [filterHR, setFilterHR] = useState(false);
  const [selectedColleges, setSelectedColleges] = useState([]);
  const [showCollegesModal, setShowCollegesModal] = useState(false);

  useEffect(() => {
    fetchAnnouncements();
    const announcementsSubscription = supabase
      .channel('public:announcements')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'announcements' },
        (payload) => {
          fetchAnnouncements(0, false, searchQueryRef.current);
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(announcementsSubscription); };
  }, []);

  const fetchAnnouncements = async (nextPage = 0, append = false, query = '') => {
    setFetchError(null);
    if (nextPage === 0 && announcements.length === 0) setLoading(true);
    if (nextPage > 0) setLoadingMore(true);

    const start = nextPage * PAGE_SIZE;
    const end = start + PAGE_SIZE - 1;
    const trimmedQuery = query?.trim();
    const searchFilter = trimmedQuery ? `%${trimmedQuery}%` : null;

    try {
      let request = supabase
        .from('announcements')
        .select(`*, profiles ( staff_name, avatar_url )`, { count: 'exact' })
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: false });

      if (searchFilter) {
        request = request.or(`title.ilike.${searchFilter},category.ilike.${searchFilter},content.ilike.${searchFilter}`);
      }

      const { data, error, count } = await request.range(start, end);

      if (!error) {
        setAnnouncements(prev => append ? [...prev, ...data] : data);
        setPage(nextPage);
        const loadedCount = append ? announcements.length + data.length : data.length;
        setHasMore(data.length === PAGE_SIZE && (count === null || loadedCount < count));
      } else {
        setFetchError('Unable to load announcements.');
      }
    } catch (fetchException) {
      setFetchError(fetchException?.message || 'Connection failed. Please retry.');
    } finally {
      setLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    setPage(0);
    setHasMore(true);
    fetchAnnouncements(0, false, searchQuery);
  };

  useEffect(() => { searchQueryRef.current = searchQuery; }, [searchQuery]);

  const handleLoadMore = () => {
    if (loading || refreshing || loadingMore || !hasMore || fetchError) return;
    fetchAnnouncements(page + 1, true, searchQuery);
  };

  const handleSearch = () => {
    setPage(0);
    setHasMore(true);
    fetchAnnouncements(0, false, searchQuery);
  };

  const resetSearch = () => {
    setSearchQuery('');
    setIsSearching(false);
    setPage(0);
    setHasMore(true);
    fetchAnnouncements(0, false, '');
  };

  const downloadImage = async (uri) => {
    setDownloading(true);
    try {
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Camera roll permission is required to download images.');
        setDownloading(false);
        return;
      }
      const fileUri = FileSystem.documentDirectory + uri.substring(uri.lastIndexOf('/') + 1);
      const downloadResult = await FileSystem.downloadAsync(uri, fileUri);
      const asset = await MediaLibrary.createAssetAsync(downloadResult.uri);
      const album = await MediaLibrary.getAlbumAsync('JUConnect Downloads');
      if (album == null) {
        await MediaLibrary.createAlbumAsync('JUConnect Downloads', asset, false);
      } else {
        await MediaLibrary.addAssetsToAlbumAsync([asset], album, false);
      }
      Alert.alert('Success', 'Image saved to your gallery.');
    } catch (error) {
      Alert.alert('Error', 'Failed to download image. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  const openFullViewImage = (uri) => {
    setFullViewImage(uri);
    setFullImageSize({ width, height: height * 0.8 });
  };

  useEffect(() => {
    if (!fullViewImage) return;
    Image.getSize(fullViewImage, (imgWidth, imgHeight) => {
      const maxWidth = width;
      const maxHeight = height * 0.85;
      const scale = Math.min(maxWidth / imgWidth, maxHeight / imgHeight, 1);
      setFullImageSize({ width: imgWidth * scale, height: imgHeight * scale });
    }, () => {
      setFullImageSize({ width, height: height * 0.8 });
    });
  }, [fullViewImage]);

  const filteredData = useMemo(() => {
    const selectedFilters = [];
    if (filterPresident) selectedFilters.push('President Office');
    if (filterHR) selectedFilters.push('HR');
    selectedFilters.push(...selectedColleges);

    return announcements.filter(item => {
      return selectedFilters.length === 0 || selectedFilters.includes(item.profiles?.staff_name);
    });
  }, [announcements, filterPresident, filterHR, selectedColleges]);

  const renderItem = ({ item }) => (
    <View style={styles.postCard}>
      <View style={styles.cardInternalPadding}>
        {item.is_pinned && (
          <View style={styles.pinnedLabel}>
            <Ionicons name="pin" size={14} color="#E11D48" />
            <Text style={styles.pinnedText}>PINNED</Text>
          </View>
        )}
        
        <View style={styles.cardHeader}>
          <CategoryBadge category={item.category} />
          <Text style={styles.dateText}>
            {new Date(item.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
          </Text>
        </View>

        <TouchableOpacity onPress={() => setSelectedPost(item)}>
          <Text style={styles.postTitle}>{item.title}</Text>
          <Text style={styles.postExcerpt} numberOfLines={3}>{item.content}</Text>
        </TouchableOpacity>
      </View>

      {/* Edge-to-edge carousel */}
      <ImageCarousel item={item} onImagePress={openFullViewImage} />

      <View style={[styles.cardInternalPadding, styles.cardFooter]}>
        <View style={styles.authorGroup}>
           <View style={styles.avatarMini}>
             <Text style={styles.avatarLetter}>{(item.profiles?.staff_name || 'J')[0]}</Text>
           </View>
           <Text style={styles.authorName}>{item.profiles?.staff_name || 'JU Staff'}</Text>
        </View>
        <TouchableOpacity style={styles.readMoreBtn} onPress={() => setSelectedPost(item)}>
          <Text style={styles.readMoreText}>Read</Text>
          <Ionicons name="arrow-forward-circle" size={18} color={COLORS.juBlue} />
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      
      {/* HEADER SECTION WITH DECORATIVE BLOBS */}
      <View style={styles.headerContainer}>
        <View style={styles.headerBlob1} />
        <View style={styles.headerBlob2} />
        <SafeAreaView>
          <View style={styles.headerContent}>
            {!isSearching ? (
              <>
                <View>
                  <Text style={styles.brandTitle}>JU <Text style={{color: '#38BDF8'}}>CONNECT</Text></Text>
                  <Text style={styles.brandSub}>OFFICIAL ANNOUNCEMENTS</Text>
                </View>
                <TouchableOpacity style={styles.iconCircle} onPress={() => setIsSearching(true)}>
                  <Ionicons name="search" size={20} color={COLORS.juBlue} />
                </TouchableOpacity>
              </>
            ) : (
              <View style={styles.searchBar}>
                <Ionicons name="search" size={20} color={COLORS.textMuted} />
                <TextInput 
                  autoFocus 
                  placeholder="Search announcements..." 
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.searchInput}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  onSubmitEditing={handleSearch}
                  returnKeyType="search"
                />
                <TouchableOpacity onPress={resetSearch}>
                  <Ionicons name="close-circle" size={22} color={COLORS.textMuted} />
                </TouchableOpacity>
              </View>
            )}
          </View>
        </SafeAreaView>
      </View>

      {/* SCROLLABLE FILTER BAR */}
      <View style={styles.filterWrapper}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScrollContent}>
          <TouchableOpacity 
            onPress={() => setFilterPresident(!filterPresident)} 
            style={[styles.filterBtn, filterPresident && styles.filterBtnActive]}
          >
            <Ionicons name="briefcase-outline" size={14} color={filterPresident ? COLORS.white : COLORS.juBlue} style={{marginRight: 6}} />
            <Text style={[styles.filterBtnText, filterPresident && styles.filterBtnTextActive]}>President Office</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            onPress={() => setFilterHR(!filterHR)} 
            style={[styles.filterBtn, filterHR && styles.filterBtnActive]}
          >
            <Ionicons name="people-outline" size={14} color={filterHR ? COLORS.white : COLORS.juBlue} style={{marginRight: 6}} />
            <Text style={[styles.filterBtnText, filterHR && styles.filterBtnTextActive]}>HR</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            onPress={() => setShowCollegesModal(true)} 
            style={[styles.filterBtn, selectedColleges.length > 0 && styles.filterBtnActive]}
          >
            <Ionicons name="school-outline" size={14} color={selectedColleges.length > 0 ? COLORS.white : COLORS.juBlue} style={{marginRight: 6}} />
            <Text style={[styles.filterBtnText, selectedColleges.length > 0 && styles.filterBtnTextActive]}>Colleges</Text>
            {selectedColleges.length > 0 && (
              <View style={styles.collegeCountBadge}>
                <Text style={styles.collegeCountText}>{selectedColleges.length}</Text>
              </View>
            )}
            <Ionicons name="chevron-down" size={14} color={selectedColleges.length > 0 ? COLORS.white : COLORS.juBlue} style={{marginLeft: 4}} />
          </TouchableOpacity>
        </ScrollView>
      </View>

      {loading && announcements.length === 0 ? (
        <View style={styles.loadingBlock}>
          <AnimatedFeedLoader />
        </View>
      ) : fetchError && announcements.length === 0 ? (
        <View style={styles.errorBlock}>
          <Ionicons name="cloud-offline-outline" size={60} color={COLORS.textMuted} style={{marginBottom: 15}} />
          <Text style={styles.errorTitle}>Connection Lost</Text>
          <Text style={styles.errorMessage}>We couldn't reach the servers. Please check your connection and try again.</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={fetchAnnouncements}>
            <Text style={styles.retryText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filteredData}
          renderItem={renderItem}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.listPadding}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={COLORS.juBlue} />
          }
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.5}
          ListFooterComponent={loadingMore ? (
            <View style={styles.loadingMoreBlock}>
              <ActivityIndicator size="small" color={COLORS.juBlue} />
              <Text style={styles.loadingMoreText}>Loading older posts...</Text>
            </View>
          ) : null}
        />
      )}

      {/* COLLEGES SELECTION MODAL */}
      <Modal visible={showCollegesModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Filter by College</Text>
            <TouchableOpacity onPress={() => setShowCollegesModal(false)} style={styles.closeCircle}>
              <Ionicons name="close" size={20} color={COLORS.textMain} />
            </TouchableOpacity>
          </View>
          <FlatList
            data={collegesList}
            renderItem={({ item }) => (
              <TouchableOpacity 
                activeOpacity={0.7}
                onPress={() => {
                  if (selectedColleges.includes(item)) {
                    setSelectedColleges(selectedColleges.filter(c => c !== item));
                  } else {
                    setSelectedColleges([...selectedColleges, item]);
                  }
                }} 
                style={styles.collegeItem}
              >
                <Text style={[styles.collegeText, selectedColleges.includes(item) && styles.collegeTextSelected]}>{item}</Text>
                {selectedColleges.includes(item) ? (
                  <Ionicons name="checkmark-circle" size={24} color={COLORS.juBlue} />
                ) : (
                  <Ionicons name="ellipse-outline" size={24} color="#CBD5E1" />
                )}
              </TouchableOpacity>
            )}
            keyExtractor={(item) => item}
            contentContainerStyle={{paddingBottom: 20}}
          />
          <View style={styles.modalFooter}>
             <TouchableOpacity onPress={() => setShowCollegesModal(false)} style={styles.modalDoneBtn}>
               <Text style={styles.modalDoneText}>Show Results</Text>
             </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>

      {/* FULL IMAGE ZOOM & DOWNLOAD MODAL */}
      <Modal visible={!!fullViewImage} transparent={true} animationType="fade">
        <View style={styles.fullViewOverlay}>
          <SafeAreaView style={styles.fullViewHeader}>
            <TouchableOpacity style={styles.fullViewIconBg} onPress={() => setFullViewImage(null)}>
              <Ionicons name="close" size={24} color="white" />
            </TouchableOpacity>
            
            {downloading ? (
                <View style={styles.fullViewIconBg}>
                  <ActivityIndicator size="small" color="white" />
                </View>
            ) : (
                <TouchableOpacity style={styles.fullViewIconBg} onPress={() => downloadImage(fullViewImage)}>
                  <Ionicons name="download-outline" size={22} color="white" />
                </TouchableOpacity>
            )}
          </SafeAreaView>
          
          <View style={styles.zoomContainer}>
            <ImageZoom 
                cropWidth={width}
                cropHeight={height}
                imageWidth={fullImageSize.width}
                imageHeight={fullImageSize.height}
                minScale={1}
                maxScale={3}
                enableSwipeDown={true}
                onSwipeDown={() => setFullViewImage(null)}
            >
              <Image source={{ uri: fullViewImage }} style={[styles.fullImage, { width: fullImageSize.width, height: fullImageSize.height }]} resizeMode="contain" />
            </ImageZoom>
          </View>
        </View>
      </Modal>

      {/* DETAIL MODAL */}
      <Modal visible={!!selectedPost} animationType="slide" presentationStyle="formSheet">
        {selectedPost && (
          <View style={styles.detailContainer}>
            <View style={styles.detailStickyHeader}>
              <TouchableOpacity onPress={() => setSelectedPost(null)} style={styles.closeCircle}>
                <Ionicons name="chevron-down" size={24} color={COLORS.textMain} />
              </TouchableOpacity>
              <CategoryBadge category={selectedPost.category} />
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.detailBody}>
                <Text style={styles.detailTitle}>{selectedPost.title}</Text>
                <Text style={styles.detailDate}>
                  <Ionicons name="calendar-outline" size={14} color={COLORS.textMuted}/> {new Date(selectedPost.created_at).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                </Text>
                
                <ImageCarousel item={selectedPost} onImagePress={(uri) => setFullViewImage(uri)} />

                {renderContentWithLinks(selectedPost.content)}

                <View style={styles.authorCard}>
                  <View style={[styles.avatarMini, {width: 40, height: 40, borderRadius: 20}]}>
                     <Text style={[styles.avatarLetter, {fontSize: 18}]}>{(selectedPost.profiles?.staff_name || 'J')[0]}</Text>
                  </View>
                  <View style={{marginLeft: 12}}>
                    <Text style={styles.authorLabel}>PUBLISHED BY</Text>
                    <Text style={styles.authorNameLarge}>{selectedPost.profiles?.staff_name || 'JU Staff'}</Text>
                  </View>
                </View>
              </View>
            </ScrollView>
          </View>
        )}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgLight },
  
  // Header Styles
  headerContainer: { 
    backgroundColor: COLORS.juBlue, 
    paddingBottom: 25, 
    borderBottomLeftRadius: 30, 
    borderBottomRightRadius: 30,
    overflow: 'hidden',
    shadowColor: COLORS.juBlue,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
    position: 'relative'
  },
  headerBlob1: { position: 'absolute', width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(255,255,255,0.05)', top: -50, right: -50 },
  headerBlob2: { position: 'absolute', width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(255,255,255,0.03)', top: 50, left: -40 },
  headerContent: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 15, zIndex: 1 },
  brandTitle: { color: COLORS.white, fontSize: 26, fontWeight: '900', letterSpacing: -0.5 },
  brandSub: { color: 'rgba(255,255,255,0.8)', fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginTop: 2 },
  iconCircle: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.white, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: {width:0, height:4} },
  
  // Search
  searchBar: { flex: 1, flexDirection: 'row', backgroundColor: COLORS.white, borderRadius: 16, paddingHorizontal: 15, height: 48, alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10 },
  searchInput: { flex: 1, marginLeft: 10, fontSize: 16, color: COLORS.textMain, fontWeight: '500' },

  // Filter Bar
  filterWrapper: { backgroundColor: COLORS.bgLight, zIndex: -1 },
  filterScrollContent: { paddingHorizontal: 20, paddingVertical: 15, alignItems: 'center' },
  filterBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 24, backgroundColor: COLORS.white, flexDirection: 'row', alignItems: 'center', marginRight: 10, shadowColor: COLORS.juBlue, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2 },
  filterBtnActive: { backgroundColor: COLORS.juBlue },
  filterBtnText: { fontSize: 13, fontWeight: '700', color: COLORS.juBlue },
  filterBtnTextActive: { color: COLORS.white },
  collegeCountBadge: { backgroundColor: '#38BDF8', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2, marginLeft: 6 },
  collegeCountText: { color: COLORS.white, fontSize: 10, fontWeight: '900' },

  // List & Cards
  listPadding: { paddingHorizontal: 20, paddingBottom: 100, paddingTop: 5 },
  postCard: { backgroundColor: COLORS.white, borderRadius: 24, marginBottom: 24, overflow: 'hidden', shadowColor: COLORS.juBlue, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.08, shadowRadius: 16, elevation: 5 },
  cardInternalPadding: { padding: 20 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  pinnedLabel: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, backgroundColor: '#FFF0ED', alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  pinnedText: { fontSize: 11, fontWeight: '900', color: '#E11D48', marginLeft: 4, letterSpacing: 0.5 },
  dateText: { fontSize: 12, color: COLORS.textMuted, fontWeight: '600' },
  postTitle: { fontSize: 20, fontWeight: '900', color: COLORS.textMain, marginBottom: 8, lineHeight: 26 },
  postExcerpt: { fontSize: 15, color: COLORS.textMuted, lineHeight: 22, fontWeight: '400' },

  // Carousel
  carouselContainer: { width: '100%', marginVertical: 4 },
  carouselItem: { backgroundColor: '#F8FAFC' },
  carouselImage: { width: '100%', height: '100%' },
  imgCounter: { position: 'absolute', top: 12, right: 12, backgroundColor: 'rgba(15, 23, 42, 0.7)', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, backdropFilter: 'blur(10px)' },
  counterText: { color: 'white', fontSize: 11, fontWeight: '800' },
  dotContainer: { flexDirection: 'row', justifyContent: 'center', marginTop: 12, marginBottom: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#E2E8F0', marginHorizontal: 4 },
  activeDot: { backgroundColor: COLORS.juBlue, width: 20 }, // Wider active dot for modern feel

  // Footer & Author
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#F8FAFC', paddingTop: 16, marginTop: 4 },
  authorGroup: { flexDirection: 'row', alignItems: 'center' },
  avatarMini: { width: 28, height: 28, borderRadius: 14, backgroundColor: COLORS.juGreen, justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  avatarLetter: { color: 'white', fontSize: 13, fontWeight: '900' },
  authorName: { fontSize: 13, fontWeight: '700', color: COLORS.textMain },
  readMoreBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F0F4F8', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  readMoreText: { color: COLORS.juBlue, fontWeight: '800', fontSize: 12, marginRight: 6 },

  // Badges
  badge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  badgeText: { fontSize: 10, fontWeight: '900', letterSpacing: 0.5 },

  // Full Image Modal
  fullViewOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)' },
  fullViewHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, position: 'absolute', top: 0, left: 0, right: 0, zIndex: 100, height: 100 },
  fullViewIconBg: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center' },
  zoomContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  fullImage: { width: '100%', height: '100%' },

  // Detail Modal
  detailContainer: { flex: 1, backgroundColor: COLORS.white },
  detailStickyHeader: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 10, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#F8FAFC' },
  closeCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F1F5F9', justifyContent: 'center', alignItems: 'center' },
  detailBody: { padding: 20, paddingBottom: 60 },
  detailTitle: { fontSize: 28, fontWeight: '900', color: COLORS.textMain, marginBottom: 12, lineHeight: 34 },
  detailDate: { fontSize: 14, color: COLORS.textMuted, marginBottom: 24, fontWeight: '600' },
  detailContent: { fontSize: 17, color: COLORS.textMain, lineHeight: 28, marginTop: 24 },
  linkText: { color: '#2563EB', textDecorationLine: 'underline' },
  authorCard: { marginTop: 40, padding: 20, backgroundColor: '#F8FAFC', borderRadius: 20, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#E2E8F0' },
  authorLabel: { fontSize: 11, color: COLORS.textMuted, fontWeight: '800', letterSpacing: 1 },
  authorNameLarge: { fontSize: 18, fontWeight: '900', color: COLORS.textMain, marginTop: 2 },

  // States & Loading
  loadingBlock: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loaderWrapper: { alignItems: 'center' },
  loaderCircles: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', marginBottom: 24 },
  loaderDot: { width: 16, height: 16, borderRadius: 8, backgroundColor: COLORS.juBlue, marginHorizontal: 6 },
  loadingTitle: { fontSize: 18, fontWeight: '900', color: COLORS.juBlue, marginBottom: 4 },
  loadingText: { fontSize: 14, color: COLORS.textMuted, fontWeight: '500' },
  
  errorBlock: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 30 },
  errorTitle: { fontSize: 22, fontWeight: '900', color: COLORS.textMain, marginBottom: 10 },
  errorMessage: { textAlign: 'center', fontSize: 15, color: COLORS.textMuted, marginBottom: 24, lineHeight: 22 },
  retryBtn: { backgroundColor: COLORS.juBlue, paddingHorizontal: 32, paddingVertical: 14, borderRadius: 25, shadowColor: COLORS.juBlue, shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.3, shadowRadius: 8 },
  retryText: { color: COLORS.white, fontSize: 15, fontWeight: '800' },
  loadingMoreBlock: { paddingVertical: 30, alignItems: 'center', justifyContent: 'center' },
  loadingMoreText: { marginTop: 10, fontSize: 13, color: COLORS.textMuted, fontWeight: '600' },

  // College Modal
  modalContainer: { flex: 1, backgroundColor: COLORS.white },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  modalTitle: { fontSize: 22, fontWeight: '900', color: COLORS.textMain },
  collegeItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: '#F8FAFC' },
  collegeText: { fontSize: 16, color: COLORS.textMain, fontWeight: '500' },
  collegeTextSelected: { color: COLORS.juBlue, fontWeight: '800' },
  modalFooter: { padding: 20, borderTopWidth: 1, borderTopColor: '#F1F5F9', backgroundColor: COLORS.white },
  modalDoneBtn: { backgroundColor: COLORS.juBlue, padding: 16, borderRadius: 16, alignItems: 'center', shadowColor: COLORS.juBlue, shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.2, shadowRadius: 8 },
  modalDoneText: { color: COLORS.white, fontSize: 16, fontWeight: '800' }
});