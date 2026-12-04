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

    // Match the PHP article routes: media categories take precedence over
    // election (11), perspective (12), and ordinary article categories.
    const categoryIds = (post.categories || []).map(Number);
    const mediaType = categoryIds.includes(10) ? 'short' :
      categoryIds.includes(9) ? 'podcast' : 'article';

    const videoId = extractVideoId(post.content?.rendered);

    const rawSeo = post.yoast_head_json;
    const validSeo = rawSeo && typeof rawSeo === 'object' &&
      (!Array.isArray(rawSeo) || rawSeo.length === 0);
    const seo = validSeo ? rawSeo : {};
    const seoRobots = rawSeo == null ? null : (validSeo ? seo.robots : false);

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
      seoRobots,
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


  function validSlug(value) {
    return typeof value === 'string' && /^[a-z0-9-]{1,200}$(?![\s\S])/.test(value);
  }

  function pagination(response, count, page, perPage) {
    const raw = response.headers.get('X-WP-TotalPages');
    const pages = raw !== null && /^\d+$/.test(raw) ? Number(raw) : null;
    if (pages !== null && (!Number.isSafeInteger(pages) || (count > 0 && pages < page))) {
      throw new Error('Invalid WordPress pagination header.');
    }
    const totalHeader = response.headers.get('X-WP-Total');
    const total = totalHeader !== null && /^\d+$/.test(totalHeader) ? Number(totalHeader) : null;
    return {
      totalPages: pages,
      total: Number.isSafeInteger(total) ? total : null,
      hasMore: pages === null ? count === perPage : page < pages
    };
  }

  async function requestPosts(params) {
    const query = new URLSearchParams({ status: 'publish', _embed: '1', ...params });
    const page = Number(query.get('page') || 1);
    const perPage = Number(query.get('per_page') || 10);
    const response = await fetch(API + '/posts?' + query.toString(), { cache: 'no-store' });
    if (!response.ok) {
      // WordPress reports a page beyond the final page with this specific code.
      // This is expected when a headerless result ends on a full page.
      if (page > 1 && response.status === 400) {
        let error;
        try { error = await response.json(); } catch (_) { /* report the HTTP error below */ }
        if (error && error.code === 'rest_post_invalid_page_number') {
          return { posts: [], totalPages: page - 1, total: null, hasMore: false, outOfRange: true };
        }
      }
      throw new Error('WordPress API error: ' + response.status);
    }
    const posts = await response.json();
    if (!Array.isArray(posts)) throw new Error('Invalid WordPress response.');
    const info = pagination(response, posts.length, page, perPage);
    if (!posts.length && info.hasMore) throw new Error('Empty WordPress page before the final page.');
    return {
      posts: posts.filter(post => post.status === 'publish'),
      pageSignature: posts.length ? posts.map(post => String(post.id)).sort().join(',') : '',
      ...info
    };
  }

  async function getPostsPage(page = 1, perPage = 20) {
    const result = await requestPosts({ page: String(page), per_page: String(perPage), orderby: 'date', order: 'desc' });
    return { ...result, posts: result.posts.map(normalizePost) };
  }

  let postsRequest = null;
  async function getPosts() {
    if (postsRequest) return postsRequest;
    postsRequest = (async function () {
      const seen = new Map();
      const seenPages = new Set();
      let page = 1;
      let expectedPages = null;
      while (page <= 10000) {
        const result = await getPostsPage(page, 100);
        if (result.outOfRange && expectedPages !== null && page <= expectedPages) {
          throw new Error('WordPress pagination ended before the advertised final page.');
        }
        if (result.totalPages !== null && !result.outOfRange) expectedPages = result.totalPages;
        if (result.pageSignature && seenPages.has(result.pageSignature)) {
          throw new Error('WordPress pagination repeated a page; content may be incomplete.');
        }
        if (result.pageSignature) seenPages.add(result.pageSignature);
        let added = 0;
        for (const post of result.posts) {
          if (!seen.has(post.id)) { seen.set(post.id, post); added++; }
        }
        if (page > 1 && result.posts.length && !added) {
          throw new Error('WordPress pagination repeated a page; content may be incomplete.');
        }
        if (!result.hasMore) return Array.from(seen.values());
        page++;
      }
      throw new Error('WordPress pagination limit exceeded; content may be incomplete.');
    })();
    try { return await postsRequest; } finally { postsRequest = null; }
  }

  async function getPost(idOrSlug, lookupType = 'auto') {
    const value = typeof idOrSlug === 'string' ? idOrSlug : '';
    const byId = lookupType === 'id' || (lookupType !== 'slug' && /^wp-\d+$/.test(value));
    if (byId ? !/^wp-\d+$/.test(value) : !validSlug(value)) return null;
    const params = { per_page: '1' };
    if (byId) params.include = value.slice(3);
    else params.slug = value;
    const result = await requestPosts(params);
    const post = result.posts[0];
    // Do not render a different post from the slug used by the PHP metadata.
    if (!post || (byId ? String(post.id) !== value.slice(3) : post.slug !== value)) return null;
    return normalizePost(post);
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
      total: result.total,
      hasMore: result.hasMore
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
      total: result.total,
      hasMore: result.hasMore
    };
  }

  async function getTags() {
    const tags = new Map();
    for (let page = 1; page <= 10000; page++) {
      const response = await fetch(API + '/tags?per_page=100&hide_empty=true&page=' + page, { cache: 'no-store' });
      if (!response.ok) {
        if (page > 1 && response.status === 400) {
          let error;
          try { error = await response.json(); } catch (_) { /* report the HTTP error below */ }
          if (error && error.code === 'rest_term_invalid_page_number') return Array.from(tags.values());
        }
        throw new Error('WordPress tags API error: ' + response.status);
      }
      const items = await response.json();
      if (!Array.isArray(items)) throw new Error('Invalid WordPress tags response.');
      const info = pagination(response, items.length, page, 100);
      let added = 0;
      for (const tag of items) {
        const id = String(tag.id);
        if (!tags.has(id)) { tags.set(id, { id, name: tag.name, slug: tag.slug, count: tag.count }); added++; }
      }
      if ((items.length && !added) || (!items.length && info.hasMore)) throw new Error('WordPress tag pagination repeated or skipped a page.');
      if (!info.hasMore) return Array.from(tags.values());
    }
    throw new Error('WordPress tag pagination limit exceeded.');
  }

  // Unknown original dates are migration dates; keep that archive after dated posts.
  function comparePublished(a, b) {
    const aUnknown = a.originalDateUnknown || !Number.isFinite(Date.parse(a.publishDate));
    const bUnknown = b.originalDateUnknown || !Number.isFinite(Date.parse(b.publishDate));
    if (aUnknown !== bUnknown) return aUnknown ? 1 : -1;
    if (!aUnknown) return Date.parse(b.publishDate) - Date.parse(a.publishDate);
    const ao = a.archiveOrder > 0 ? a.archiveOrder : Infinity;
    const bo = b.archiveOrder > 0 ? b.archiveOrder : Infinity;
    return ao - bo || 0;
  }

  window.AngleWordPress = {
    comparePublished,
    getPosts,
    getPostsPage,
    getCategoryPosts,
    getFilteredPosts,
    getPost,
    validSlug,
    getTags,
    normalizePost
  };
})();
