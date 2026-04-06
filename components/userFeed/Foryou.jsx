import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  Image,
  FlatList,
  TouchableOpacity,
  Modal,
  Pressable,
  StyleSheet,
  Dimensions,
  ActivityIndicator,
  RefreshControl
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, useRouter } from 'expo-router';
import LoadingPlaceholder from './LoadingPlaceholder';
import { supabase } from '../../app/supa/supabase-client';
import moment from 'moment';
import { LinearGradient } from 'expo-linear-gradient';

const { width } = Dimensions.get('window');
const POSTS_PER_PAGE = 10;
const POST_IMAGE_SIZE = width;
const AVATAR_SIZE = 40;

const ForYou = () => {
  const [selectedPost, setSelectedPost] = useState(null);
  const [showMenu, setShowMenu] = useState(false);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [userId, setUserId] = useState(null);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const router = useRouter();

  const styles = useMemo(() => getStyles(), []);

  useEffect(() => {
    let isMounted = true;
    let postsSubscription = null;

    const initialize = async () => {
      try {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError || !sessionData.session?.user) {
          router.push(`../welcome/welcome`);
          return;
        }

        const currentUserId = sessionData.session.user.id;
        if (isMounted) setUserId(currentUserId);

        await fetchPosts(0, true, currentUserId);

        setupRealtimeSubscriptions(currentUserId);
      } catch (error) {
        console.error('Initialization error:', error);
        if (isMounted) {
          setError(error.message);
          setLoading(false);
        }
      }
    };

    const setupRealtimeSubscriptions = (currentUserId) => {
      postsSubscription = supabase
        .channel('public-posts-changes')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'posts',
          },
          async (payload) => {
            if (!isMounted) return;
            handlePostChange(payload, currentUserId);
          }
        )
        .subscribe();
    };

    initialize();

    return () => {
      isMounted = false;
      if (postsSubscription) supabase.removeChannel(postsSubscription);
    };
  }, []);

  const handlePostChange = async (payload, currentUserId) => {
    const { data: profileData } = await supabase
      .from('profiles')
      .select('id, staff_name, avatar_url')
      .eq('id', payload.new?.owner || payload.old?.owner)
      .single();

    switch (payload.eventType) {
      case 'INSERT':
        const newPost = {
          ...payload.new,
          staff_name: profileData?.staff_name || 'Anonymous',
          avatar_url: profileData?.avatar_url || 'https://plabsphere.com/images/default_avatar.jpg',
        };
        setPosts(prev => [newPost, ...prev].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)));
        break;
      case 'UPDATE':
        setPosts(prev => prev.map(post => 
          post.id === payload.new.id ? { 
            ...payload.new, 
            staff_name: profileData?.staff_name || post.staff_name,
            avatar_url: profileData?.avatar_url || post.avatar_url,
          } : post
        ));
        break;
      case 'DELETE':
        setPosts(prev => prev.filter(post => post.id !== payload.old.id));
        break;
    }
  };

  const fetchPosts = useCallback(async (pageNumber, isInitial = false, currentUserId) => {
    if (!hasMore && !isInitial) return;

    try {
      if (!isInitial) setLoadingMore(true);

      const { data: postsData, error: postsError } = await supabase
        .from('posts')
        .select('id, owner, content, created_at, post_image')
        .order('created_at', { ascending: false })
        .range(pageNumber * POSTS_PER_PAGE, (pageNumber + 1) * POSTS_PER_PAGE - 1);

      if (postsError) throw postsError;
      if (postsData.length === 0) {
        setHasMore(false);
        return;
      }

      const profilesData = await fetchProfiles(postsData);
      const enrichedPosts = await enrichPosts(postsData, profilesData);

      setPosts(prev => isInitial ? enrichedPosts : [...prev, ...enrichedPosts]);
      setPage(pageNumber);
      setHasMore(postsData.length === POSTS_PER_PAGE);
    } catch (error) {
      console.error('Error fetching posts:', error);
      setError(error.message);
    } finally {
      if (isInitial) setLoading(false);
      else setLoadingMore(false);
    }
  }, [hasMore]);

  const fetchProfiles = async (postsData) => {
    const ownerIds = [...new Set(postsData.map(post => post.owner))];
    const { data: profilesData, error: profilesError } = await supabase
      .from('profiles')
      .select('id, staff_name, avatar_url')
      .in('id', ownerIds);
    
    if (profilesError) throw profilesError;
    return profilesData || [];
  };

  const enrichPosts = async (postsData, profilesData) => {
    return postsData.map((post) => {
      const profile = profilesData.find(p => p.id === post.owner) || {};
      return {
        ...post,
        staff_name: profile.staff_name || 'Anonymous',
        avatar_url: profile.avatar_url || 'https://plabsphere.com/images/default_avatar.jpg',
      };
    });
  };

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const currentUserId = sessionData.session?.user?.id;
      await fetchPosts(0, true, currentUserId);
      setPage(0);
      setHasMore(true);
    } catch (error) {
      console.error('Error refreshing:', error);
      setError(error.message);
    } finally {
      setRefreshing(false);
    }
  }, [fetchPosts]);

  const loadMorePosts = useCallback(() => {
    if (!loadingMore && hasMore) {
      fetchPosts(page + 1);
    }
  }, [loadingMore, hasMore, page, fetchPosts]);

  const renderPost = useCallback(({ item }) => {
    return (
      <LinearGradient 
        colors={['#FFFFFF', '#F8FAFF']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.postContainer}
      >
        <View style={styles.postHeader}>
          <View style={styles.userInfo}>
            <LinearGradient
              colors={['#667EEA', '#764BA2']}
              style={styles.avatarGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <Image 
                source={{ uri: item.avatar_url }} 
                style={styles.avatar}
                defaultSource={{ uri: 'https://plabsphere.com/images/default_avatar.jpg' }}
              />
            </LinearGradient>
            <View style={styles.userInfoText}>
             
                <TouchableOpacity>
                  <Text style={styles.userName}>{item.staff_name}</Text>
                </TouchableOpacity>
              
              <Text style={styles.timeStamp}>{moment(item.created_at).fromNow()}</Text>
            </View>
          </View>
          
          <TouchableOpacity 
          
            style={styles.menuButton}
          >
            <Ionicons name="ellipsis-horizontal" size={20} color="#6B7280" />
          </TouchableOpacity>
        </View>

        {item.owner === userId && (
          <LinearGradient
            colors={['#1aa4ffff', '#764BA2']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.ownerBadge}
          >
            <Text style={styles.ownerText}>Your Post</Text>
          </LinearGradient>
        )}

        <Text style={styles.postText}>{item.content}</Text>

        {item.post_image && (
          <View style={styles.postImageContainer}>
            <Image 
              source={{ uri: item.post_image }} 
              style={styles.postImage}
              resizeMode="cover"
            />
            <LinearGradient
              colors={['transparent', 'rgba(0,0,0,0.1)']}
              style={styles.imageOverlay}
              start={{ x: 0, y: 0.8 }}
              end={{ x: 0, y: 1 }}
            />
          </View>
        )}

       
      </LinearGradient>
    );
  }, [userId]);

  const MenuModal = useCallback(() => {
    if (!selectedPost) return null;

    const handleReportPost = () => {
      setShowMenu(false);
      router.push(`/screens/report?id=${selectedPost.id}`);
    };

    const handleDeletePost = async () => {
      try {
        const { error } = await supabase
          .from('posts')
          .delete()
          .eq('id', selectedPost.id);
        
        if (error) throw error;
        setShowMenu(false);
      } catch (error) {
        console.error('Error deleting post:', error);
      }
    };

    return (
      <Modal
        animationType="fade"
        transparent
        visible={showMenu}
        onRequestClose={() => setShowMenu(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setShowMenu(false)}>
          <LinearGradient
            colors={['rgba(0,0,0,0.7)', 'rgba(0,0,0,0.4)']}
            style={styles.modalOverlay}
          >
            <LinearGradient
              colors={['#FFFFFF', '#F8FAFF']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.menuContainer}
            >
              {selectedPost?.owner === userId ? (
                <>
                  <TouchableOpacity
                    style={styles.menuItem}
                    onPress={handleDeletePost}
                  >
                    <LinearGradient
                      colors={['#FF416C', '#FF4B2B']}
                      style={styles.menuIconContainer}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                    >
                      <Ionicons name="trash-outline" size={20} color="white" />
                    </LinearGradient>
                    <Text style={[styles.menuText, { color: '#FF416C' }]}>Delete Post</Text>
                  </TouchableOpacity>
                  <View style={styles.divider} />
                  <TouchableOpacity
                    style={styles.menuItem}
                    onPress={() => setShowMenu(false)}
                  >
                    <Text style={styles.menuText}>Cancel</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <TouchableOpacity
                    style={styles.menuItem}
                    onPress={handleReportPost}
                  >
                    <LinearGradient
                      colors={['#FF416C', '#FF4B2B']}
                      style={styles.menuIconContainer}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                    >
                      <Ionicons name="flag-outline" size={20} color="white" />
                    </LinearGradient>
                    <Text style={[styles.menuText, { color: '#FF416C' }]}>Report Post</Text>
                  </TouchableOpacity>
                  <View style={styles.divider} />
                  <TouchableOpacity
                    style={styles.menuItem}
                    onPress={() => setShowMenu(false)}
                  >
                    <Text style={styles.menuText}>Cancel</Text>
                  </TouchableOpacity>
                </>
              )}
            </LinearGradient>
          </LinearGradient>
        </Pressable>
      </Modal>
    );
  }, [showMenu, selectedPost, router, userId]);

  if (loading) return <LoadingPlaceholder />;
  if (error) return (
    <LinearGradient
      colors={['#F8FAFF', '#FFFFFF']}
      style={styles.errorContainer}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
    >
      <LinearGradient
        colors={['#FF416C', '#FF4B2B']}
        style={styles.errorIconContainer}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <Ionicons name="warning-outline" size={32} color="white" />
      </LinearGradient>
      <Text style={styles.errorText}>Error loading posts</Text>
      <Text style={styles.errorSubText}>{error}</Text>
      <TouchableOpacity 
        style={styles.retryButton}
        onPress={handleRefresh}
      >
        <Text style={styles.retryText}>Try Again</Text>
      </TouchableOpacity>
    </LinearGradient>
  );

  return (
    <LinearGradient
      colors={['#F8FAFF', '#FFFFFF']}
      style={styles.container}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
    >
      <FlatList
        data={posts}
        keyExtractor={(item) => item.id}
        renderItem={renderPost}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.flatListContent}
        onEndReached={loadMorePosts}
        onEndReachedThreshold={0.5}
        maxToRenderPerBatch={5}
        updateCellsBatchingPeriod={100}
        windowSize={7}
        initialNumToRender={5}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={['#667EEA']}
            tintColor="#667EEA"
            progressBackgroundColor="#FFFFFF"
          />
        }
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator size="large" color="#667EEA" style={styles.loader} />
          ) : !hasMore ? (
            <LinearGradient
              colors={['#1aa4ffff', '#667EEA']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.endContainer}
            >
              <Text style={styles.endText}>You're all caught up</Text>
            </LinearGradient>
          ) : null
        }
        ListEmptyComponent={
          !loading && (
            <LinearGradient
              colors={['#FFFFFF', '#F8FAFF']}
              style={styles.emptyState}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <LinearGradient
                colors={['#667EEA', '#1aa4ffff']}
                style={styles.emptyIconContainer}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <Ionicons name="newspaper-outline" size={32} color="white" />
              </LinearGradient>
              <Text style={styles.emptyText}>No posts yet</Text>
              <Text style={styles.emptySubText}>Be the first to share something</Text>
            </LinearGradient>
          )
        }
      />
      <MenuModal />
    </LinearGradient>
  );
};

const getStyles = () => StyleSheet.create({
  container: {
    flex: 1,
  },
  flatListContent: {
    paddingVertical: 12,
  },
  postContainer: {
    borderRadius: 16,
    marginHorizontal: 16,
    marginVertical: 8,
    overflow: 'hidden',
    shadowColor: '#667EEA',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5,
  },
  postHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    paddingBottom: 12,
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  userInfoText: {
    flex: 1,
  },
  avatarGradient: {
    width: AVATAR_SIZE + 4,
    height: AVATAR_SIZE + 4,
    borderRadius: (AVATAR_SIZE + 4) / 2,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    borderWidth: 2,
    borderColor: 'white',
  },
  userName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1F2937',
  },
  timeStamp: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 2,
  },
  menuButton: {
    padding: 8,
    marginLeft: 8,
    backgroundColor: 'rgba(102, 126, 234, 0.1)',
    borderRadius: 20,
  },
  postText: {
    fontSize: 15,
    color: '#374151',
    lineHeight: 22,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  postImageContainer: {
    position: 'relative',
  },
  postImage: {
    width: '100%',
    height: POST_IMAGE_SIZE,
    backgroundColor: '#F3F4F6',
  },
  imageOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 60,
  },
  ownerBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: 'flex-start',
    marginLeft: 16,
    marginBottom: 12,
  },
  ownerText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  postFooter: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    borderTopColor: 'rgba(102, 126, 234, 0.1)',
    paddingVertical: 12,
    marginTop: 8,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(102, 126, 234, 0.1)',
  },
  actionText: {
    fontSize: 14,
    color: '#6B7280',
    marginLeft: 8,
    fontWeight: '500',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuContainer: {
    borderRadius: 20,
    width: '80%',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 20,
  },
  menuIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  menuText: {
    fontSize: 16,
    color: '#1F2937',
    fontWeight: '500',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(102, 126, 234, 0.1)',
  },
  loader: {
    marginVertical: 24,
  },
  endContainer: {
    padding: 16,
    borderRadius: 20,
    marginHorizontal: 32,
    marginVertical: 16,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#667EEA',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  endText: {
    textAlign: 'center',
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  errorIconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: '#FF416C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  errorText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F2937',
    marginTop: 16,
  },
  errorSubText: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 8,
    textAlign: 'center',
    lineHeight: 20,
  },
  retryButton: {
    marginTop: 24,
    backgroundColor: '#667EEA',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    shadowColor: '#667EEA',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  retryText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 16,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 48,
    borderRadius: 20,
    marginHorizontal: 32,
    marginVertical: 32,
    shadowColor: '#667EEA',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5,
  },
  emptyIconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F2937',
    marginTop: 16,
  },
  emptySubText: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 4,
  },
});

export default React.memo(ForYou);