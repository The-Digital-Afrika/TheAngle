(function () {
  'use strict';

  const API = 'https://cms.theangle.co.za/wp-json/wp/v2';

  function plainText(html) {
    const element = document.createElement('div');
    element.innerHTML = html || '';
    return element.textContent.trim();
  }

  function extractVideoId(html) {
    const doc = new DOMParser().parseFromString(
      html || '', 'text/html'
    );

    const elements = doc.querySelectorAll('iframe[src], a[href]');

    for (const element of elements) {
      const raw = element.getAttribute('src') ||
                  element.getAttribute('href');

      try {
        const url = new URL(raw);
        if (url.protocol !== 'https:') continue;

        const host = url.hostname.replace(/^www\./, '');
        let id = '';

        if (host === 'youtu.be') {
          id = url.pathname.split('/')[1];
        } else if ([
          'youtube.com',
          'm.youtube.com',
          'youtube-nocookie.com'
        ].includes(host)) {
          const parts = url.pathname.split('/').filter(Boolean);

          if (url.pathname === '/watch') {
            id = url.searchParams.get('v');
          } else if (['embed', 'shorts', 'live'].includes(parts[0])) {
            id = parts[1];
          }
        }

        if (/^[A-Za-z0-9_-]{11}$/.test(id || '')) {
          return id;
        }
      } catch (error) {
        continue;
      }
    }

    return '';
  }

  function normalizePost(post) {
    const embedded = post._embedded || {};
    const authors = embedded.author || [];

    const publishPressAuthors = Array.isArray(post.authors)
      ? post.authors
      : [];

    const authorProfiles = publishPressAuthors.map(author => ({
      id: author.term_id,
      name: plainText(author.display_name),
      firstName: plainText(author.first_name),
      lastName: plainText(author.last_name),
      picture: author.avatar_url || '',
      bio: plainText(author.description),
      jobTitle: plainText(author.job_title),
      isGuest: Number(author.is_guest) === 1
    })).filter(author => author.name);

    if (!authorProfiles.length && authors.length) {
      authorProfiles.push({
        id: authors[0].id,
        name: plainText(authors[0].name),
        picture: authors[0].avatar_urls?.['96'] || '',
        bio: plainText(authors[0].description),
        jobTitle: '',
        isGuest: false
      });
    }

    const primaryAuthor = authorProfiles[0] || {};
    const media = embedded['wp:featuredmedia'] || [];
    const terms = (embedded['wp:term'] || []).flat();

    const categories = terms.filter(
      term => term.taxonomy === 'category'
    );

    const category = categories[0];

    const categoryNames = categories.map(
      term => String(term.name || '').toLowerCase().trim()
    );

    const mediaType = categoryNames.some(
      name => ['short', 'shorts'].includes(name)
    ) ? 'short' : categoryNames.some(
      name => ['podcast', 'podcasts'].includes(name)
    ) ? 'podcast' : 'article';

    const videoId = extractVideoId(post.content?.rendered);

    const seo = post.yoast_head_json || {};

    const seoTitle = plainText(seo.title || post.title?.rendered)
      .replace(/\s*[-|–]\s*The Angle CMS\s*$/i, '')
      .replace(/\s*[-|–]\s*The Angle Africa\s*$/i, '');

    const seoDescription = plainText(
      seo.description ||
      seo.og_description ||
      post.excerpt?.rendered ||
      ''
    );

    const seoImage = Array.isArray(seo.og_image)
      ? seo.og_image[0]?.url || ''
      : '';


    return {
      id: 'wp-' + post.id,
      source: 'wordpress',
      mediaType,
      archiveOrder: Number(post.angle_archive_order) || 0,
      originalDateUnknown:
        post.angle_original_date_unknown === true,
      videoId,
      videoUrl: videoId
        ? 'https://www.youtube.com/watch?v=' + videoId
        : '',
      categoryIds: (post.categories || []).map(Number),
      categories: categories.map(term => term.name),
      sticky: post.sticky === true,
      tagNames: terms
        .filter(term => term.taxonomy === 'post_tag')
        .map(term => term.name),
      tagIds: terms
        .filter(term => term.taxonomy === 'post_tag')
        .map(term => String(term.id)),
      slug: post.slug,
      title: plainText(post.title?.rendered),
      excerpt: plainText(post.excerpt?.rendered),
      contentHtml: post.content?.rendered || '',
      metaTitle: seoTitle,
      metaDescription: seoDescription,
      socialTitle: plainText(seo.og_title || seoTitle)
        .replace(/\s*[-|–]\s*The Angle CMS\s*$/i, ''),
      socialDescription: plainText(
        seo.og_description || seoDescription
      ),
      socialImage: seoImage,
      seoRobots: seo.robots || {},
      publishDate: post.date_gmt ? post.date_gmt + 'Z' : post.date,
      updatedAt: post.modified_gmt ? post.modified_gmt + 'Z' : post.modified,

      author: authorProfiles.map(author => author.name).join(', ')
        || 'The Angle Africa',
      authors: authorProfiles,
      authorPicture: primaryAuthor.picture || '',
      authorBio: primaryAuthor.bio || '',
      authorTitle: primaryAuthor.jobTitle || '',
      category: category?.name || 'Articles',
      image: media[0]?.source_url || '',
      date: new Date(post.date).toLocaleDateString('en-ZA', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      }),
      publishedAt: post.date,
      status: 'published'
    };
  }


  async function requestPosts(params) {
    const query = new URLSearchParams({
      status: 'publish',
      _embed: '1',
      ...params
    });

    const response = await fetch(
      API + '/posts?' + query.toString(),
      { cache: 'no-store' }
    );

    if (!response.ok) {
      throw new Error('WordPress API error: ' + response.status);
    }

    const posts = await response.json();

    if (!Array.isArray(posts)) {
      throw new Error('Invalid WordPress response.');
    }

    return {
      posts: posts.filter(post => post.status === 'publish'),
      totalPages: Number(
        response.headers.get('X-WP-TotalPages') || 1
      ),
      total: Number(
        response.headers.get('X-WP-Total') || posts.length
      )
    };
  }

  async function getPostsPage(page = 1, perPage = 20) {
    const result = await requestPosts({
      page: String(page),
      per_page: String(perPage),
      orderby: 'date',
      order: 'desc'
    });

    return {
      posts: result.posts.map(normalizePost),
      totalPages: result.totalPages,
      total: result.total
    };
  }

  let postsRequest = null;

  async function getPosts() {
    if (postsRequest) return postsRequest;

    postsRequest = (async function () {
      const first = await getPostsPage(1, 100);
      const posts = [...first.posts];

      for (let page = 2; page <= first.totalPages; page++) {
        const result = await getPostsPage(page, 100);
        posts.push(...result.posts);
      }

      return Array.from(
        new Map(posts.map(post => [post.id, post])).values()
      );
    })();

    try {
      return await postsRequest;
    } finally {
      postsRequest = null;
    }
  }

  async function getPost(idOrSlug) {
    const value = String(idOrSlug || '').trim();

    if (!value) return null;

    const params = {
      per_page: '1'
    };

    if (/^wp-\d+$/.test(value)) {
      params.include = value.slice(3);
    } else {
      params.slug = value;
    }

    const result = await requestPosts(params);
    const post = result.posts[0];

    return post ? normalizePost(post) : null;
  }


  async function getCategoryPosts(
    categoryId,
    page = 1,
    perPage = 12,
    excludeId = null
  ) {
    const params = {
      categories: String(categoryId),
      page: String(page),
      per_page: String(perPage),
      orderby: 'date',
      order: 'desc'
    };

    if (Number(categoryId) === 5) {
      params.categories_exclude = '9,10,11,12,13';
    } else if ([11, 12].includes(Number(categoryId))) {
      params.categories_exclude = '9,10';
    }

    if (excludeId) {
      params.exclude = String(excludeId).replace(/^wp-/, '');
    }

    const result = await requestPosts(params);

    return {
      posts: result.posts.map(normalizePost),
      totalPages: result.totalPages,
      total: result.total
    };
  }


  async function getFilteredPosts(options = {}) {
    const params = {
      per_page: String(options.limit || 12),
      page: String(options.page || 1),
      orderby: 'date',
      order: 'desc'
    };

    if (options.categories?.length) {
      params.categories = options.categories.join(',');
    }

    if (options.excludeCategories?.length) {
      params.categories_exclude =
        options.excludeCategories.join(',');
    }

    if (options.tags?.length) {
      params.tags = options.tags.join(',');
    }

    if (typeof options.sticky === 'boolean') {
      params.sticky = String(options.sticky);
    }

    if (options.excludeIds?.length) {
      params.exclude = options.excludeIds
        .map(id => String(id).replace(/^wp-/, ''))
        .join(',');
    }

    const result = await requestPosts(params);

    return {
      posts: result.posts.map(normalizePost),
      totalPages: result.totalPages,
      total: result.total
    };
  }

  async function getTags() {
    const tags = [];
    let page = 1;
    let totalPages = 1;

    do {
      const response = await fetch(
        API + '/tags?per_page=100&hide_empty=true&page=' + page,
        { cache: 'no-store' }
      );

      if (!response.ok) {
        throw new Error('WordPress tags API error: ' + response.status);
      }

      totalPages = Number(
        response.headers.get('X-WP-TotalPages') || 1
      );

      tags.push(...await response.json());
      page++;
    } while (page <= totalPages);

    return tags.map(tag => ({
      id: String(tag.id),
      name: tag.name,
      slug: tag.slug,
      count: tag.count
    }));
  }

  window.AngleWordPress = {
    getPosts,
    getPostsPage,
    getCategoryPosts,
    getFilteredPosts,
    getPost,
    getTags,
    normalizePost
  };
})();
