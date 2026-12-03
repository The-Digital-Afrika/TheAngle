(function () {
  const AUTHOR_PLACEHOLDER = 'assets/svg/author-placeholder.svg';

  function escapeHtml(value) {
    return String(value || '').replace(/[&<>"']/g, function (char) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[char];
    });
  }

  async function readPost(idOrSlug) {
    if (!window.AngleWordPress) {
      throw new Error('WordPress adapter is not loaded.');
    }

    return await window.AngleWordPress.getPost(idOrSlug);
  }

  function fallbackImage(category) {
    const images = {
      Elections: '/assets/articles/e-voting-wireframes.jpeg',
      Perspectives: '/assets/hero/articles.png',
      Podcast: 'assets/svg/podcast-placeholder.svg',
      Policy: '/assets/articles/economic-policies-candidates.jpeg',
      Articles: '/assets/hero/articles.png'
    };

    return images[category] || images.Articles;
  }

  function postImage(post) {
    if (post && post.image) return post.image;
    return fallbackImage(post && post.category);
  }

  function isExternalUrl(value) {
    return /^https?:\/\//i.test(String(value || '').trim());
  }

  function hasYoutubeUrl(value) {
    return Boolean(youtubeVideoId(value));
  }

  function slugify(value) {
    return String(value || '')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 90);
  }

  function postSlug(post) {
    return slugify(post && (post.slug || post.title || post.id));
  }

  function articleDetailHref(post) {
    const section = postSection(post || {});

    if (section === 'podcast') {
      return 'Podcast.html?tab=podcast';
    }

    if (section === 'shorts') {
      return 'Podcast.html?tab=short';
    }

    const route = sectionDetails(section);

    if (post && post.slug) {
      return route.detail + '?slug=' + encodeURIComponent(post.slug);
    }

    return route.detail + '?id=' + encodeURIComponent(post.id);
  }

  function postSection(post) {
    const categories = (
      post.categories || [post.category]
    ).map(name => String(name || '').toLowerCase().trim());

    if (post.mediaType === 'short' ||
        categories.some(name => ['short', 'shorts'].includes(name))) {
      return 'shorts';
    }

    if (post.mediaType === 'podcast' ||
        categories.some(name => ['podcast', 'podcasts'].includes(name))) {
      return 'podcast';
    }

    if (categories.includes('elections')) return 'elections';
    if (categories.includes('perspectives')) return 'perspectives';
    if (categories.includes('policy')) return 'policy';

    if ((post.categoryIds || []).map(Number).includes(5) ||
        categories.includes('article') ||
        categories.includes('create article') ||
        categories.includes('articles')) return 'articles';

    return 'other';
  }

  function sectionDetails(section) {
    const sections = {
      elections: {
        page: 'Elections.html',
        detail: 'ElectionArticle.html',
        label: 'Elections'
      },
      perspectives: {
        page: 'Perspectives.html',
        detail: 'PerspectiveArticle.html',
        label: 'Perspectives'
      },
      articles: {
        page: 'Articles.html',
        detail: 'Article.html',
        label: 'Articles'
      }
    };

    return sections[section] || sections.articles;
  }

  function postHref(post) {
    if (post && post.source === 'wordpress') {
      const section = postSection(post);

      if (section === 'podcast') {
        return 'Podcast.html?tab=podcast';
      }

      if (section === 'shorts') {
        return 'Podcast.html?tab=short';
      }

      const route = sectionDetails(section);

      return route.detail + (post.slug
        ? '?slug=' + encodeURIComponent(post.slug)
        : '?id=' + encodeURIComponent(post.id));
    }

    if (post.pdfData && !post.hasPdf) return post.pdfData;
    if (post.hasPdf) return articleDetailHref(post);
    if (isExternalUrl(post.url) && !hasYoutubeUrl(post.url)) return post.url;
    return articleDetailHref(post);
  }

  function linkTarget(post) {
    return post.pdfData || (isExternalUrl(post.url) && !hasYoutubeUrl(post.url)) ? ' target="_blank" rel="noopener"' : '';
  }

  function createStoryCard(post) {
    const action = (post.pdfData || post.hasPdf) ? 'Open PDF' : (post.category === 'Podcast' ? 'Listen' : 'Read More');
    const image = postImage(post);
    const href = postHref(post);
    const target = linkTarget(post);
    const tags = tagHtml(post);

    return `
      <a class="story-card admin-story-card" href="${escapeHtml(href)}"${target} aria-label="Read ${escapeHtml(post.title)}">
        <div class="story-image" style="background-image: url('${escapeHtml(image)}');"></div>
        <div class="story-content">
          <div class="story-category">${escapeHtml(post.category || 'Articles')}</div>
          <h3 class="story-title">${escapeHtml(post.title)}</h3>
          <p class="story-excerpt">${escapeHtml(post.excerpt || post.content)}</p>
          ${tags}
          <div class="story-meta"><span>${escapeHtml(post.author)}</span></div>
          <span class="read-more">${action} &rarr;</span>
        </div>
      </a>
    `;
  }

  function createArticleCard(post) {
    const image = postImage(post);
    const href = postHref(post);
    const action = (post.pdfData || post.hasPdf) ? 'Open PDF' : 'Read More &rarr;';
    const target = linkTarget(post);
    const tags = tagHtml(post);

    return `
      <a class="article-card admin-article-card" href="${escapeHtml(href)}"${target} aria-label="Read ${escapeHtml(post.title)}">
        <div class="article-image" style="background-image: url('${escapeHtml(image)}');">
          <div class="article-category">${escapeHtml(post.category || 'Articles')}</div>
        </div>
        <div class="article-content">
          <h3 class="article-title">${escapeHtml(post.title)}</h3>
          <div class="article-meta">
            <span class="article-author">${escapeHtml(post.author)}</span>
          </div>
          <p class="article-excerpt">${escapeHtml(post.excerpt || post.content)}</p>
          ${tags}
          <span class="read-more">${action}</span>
        </div>
      </a>
    `;
  }

  function paragraphHtml(value) {
    function isHeadingLine(line) {
      return line.length <= 100 &&
        /^[A-Z0-9]/.test(line) &&
        !/[,:;]$/.test(line) &&
        !/[.!?]$/.test(line);
    }

    function paragraphBodyHtml(lines) {
      return `<p>${lines.join('<br>')}</p>`;
    }

    return escapeHtml(value)
      .split(/\n{2,}/)
      .map(function (paragraph) {
        return paragraph.trim();
      })
      .filter(Boolean)
      .map(function (paragraph) {
        const lines = paragraph.split('\n').map(function (line) {
          return line.trim();
        }).filter(Boolean);
        const firstLine = lines[0] || '';
        const h3 = firstLine.match(/^###\s+(.+)$/);
        const h2 = firstLine.match(/^##\s+(.+)$/);
        const bodyLines = lines.slice(1);

        if (h3) {
          return `<h3>${h3[1]}</h3>${bodyLines.length ? paragraphBodyHtml(bodyLines) : ''}`;
        }

        if (h2) {
          return `<h2>${h2[1]}</h2>${bodyLines.length ? paragraphBodyHtml(bodyLines) : ''}`;
        }

        if (lines.length > 1 && isHeadingLine(firstLine)) {
          return `<h2>${firstLine}</h2>${paragraphBodyHtml(bodyLines)}`;
        }

        if (lines.length === 1 && isHeadingLine(firstLine)) {
          return `<h2>${firstLine}</h2>`;
        }

        return paragraphBodyHtml(lines);
      })
      .join('');
  }

  function youtubeVideoId(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';

    try {
      const url = new URL(raw);
      const host = url.hostname.replace(/^www\./, '');

      if (host === 'youtu.be') {
        return url.pathname.split('/').filter(Boolean)[0] || '';
      }

      if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
        if (url.pathname === '/watch') return url.searchParams.get('v') || '';
        const parts = url.pathname.split('/').filter(Boolean);
        if (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') return parts[1] || '';
      }
    } catch (error) {
      return raw.match(/^[a-zA-Z0-9_-]{11}$/) ? raw : '';
    }

    return raw.match(/^[a-zA-Z0-9_-]{11}$/) ? raw : '';
  }

  function postVideoUrl(post) {
    return post.videoUrl || post.youtubeUrl || post.youtube || post.video || (hasYoutubeUrl(post.url) ? post.url : '');
  }

  function youtubeEmbedHtml(post) {
    const id = youtubeVideoId(postVideoUrl(post));
    if (!id) return '';
    const origin = window.location.origin && window.location.origin !== 'null'
      ? window.location.origin
      : '';
    const params = new URLSearchParams({
      rel: '0',
      modestbranding: '1',
      playsinline: '1'
    });

    if (origin) params.set('origin', origin);

    return `
      <div class="article-video">
        <iframe
          src="https://www.youtube-nocookie.com/embed/${escapeHtml(id)}?${escapeHtml(params.toString())}"
          title="${escapeHtml(post.title || 'The Angle video')}"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerpolicy="strict-origin-when-cross-origin"
          allowfullscreen></iframe>
      </div>
    `;
  }

  function createPodcastVideoCard(post) {
    const id = youtubeVideoId(postVideoUrl(post));
    if (!id) return createStoryCard(post);
    const title = post.title || 'The Angle Podcast';
    const description = post.excerpt || post.content || 'Watch the latest conversation from The Angle Podcast.';

    return `
      <article class="story-card admin-story-card">
        <div class="video-embed">
          <iframe
            src="https://www.youtube-nocookie.com/embed/${escapeHtml(id)}?rel=0"
            title="${escapeHtml(title)}"
            loading="lazy"
            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerpolicy="strict-origin-when-cross-origin"
            allowfullscreen></iframe>
        </div>
        <div class="story-content">
          <div class="story-category">Podcast</div>
          <h3 class="story-title">${escapeHtml(title)}</h3>
          <p class="story-excerpt">${escapeHtml(truncate(description, 150))}</p>
          <div class="story-meta"><span>${escapeHtml(post.author || 'The Angle')}</span></div>
          <a href="https://www.youtube.com/watch?v=${escapeHtml(id)}" target="_blank" rel="noopener" class="read-more">Open on YouTube →</a>
        </div>
      </article>
    `;
  }

  function authorCardHtml(post) {
    const authors = Array.isArray(post.authors) && post.authors.length
      ? post.authors
      : [{
          name: post.author || 'The Angle Africa',
          jobTitle: post.authorTitle || '',
          bio: post.authorBio || ''
        }];

    const profiles = authors.filter(author => author.name);

    if (!profiles.length) return '';

    return `
      <section class="author-card" aria-label="Author information">
        <div style="display:flex;flex-direction:column;gap:24px;">
          ${profiles.map((author, index) => `
            <div style="${index > 0
              ? 'border-top:1px solid #e5e5e5;padding-top:24px;'
              : ''}">
              <h2>${escapeHtml(author.name)}</h2>
              ${author.jobTitle
                ? `<div class="author-title">${escapeHtml(author.jobTitle)}</div>`
                : ''}
              ${author.bio
                ? `<p class="author-bio">${escapeHtml(author.bio)}</p>`
                : ''}
            </div>
          `).join('')}
        </div>
      </section>
    `;
  }

  function postTagIds(post) {
    if (post && post.source === 'wordpress') {
      return Array.isArray(post.tagIds)
        ? post.tagIds.map(String)
        : [];
    }

    const rawTags = Array.isArray(post && post.tags) ? post.tags : [];
    return rawTags.map(function (tag) {
      if (typeof tag === 'string') return tag;
      return tag && (tag.id || tag.slug || tag.name);
    }).filter(Boolean);
  }

  function tagLabel(postTag, post) {
    const names = post && post.tagNames;
    if (Array.isArray(names)) {
      const index = postTagIds(post).indexOf(postTag);
      if (names[index]) return names[index];
    }
    return String(postTag || '').replace(/-/g, ' ');
  }

  function tagHtml(post) {
    const tags = postTagIds(post);
    if (!tags.length) return '';

    return `
      <div class="article-tags">
        ${tags.map(function (tag) {
          return `<span>${escapeHtml(tagLabel(tag, post))}</span>`;
        }).join('')}
      </div>
    `;
  }

  function truncate(value, maxLength) {
    const text = String(value || '').replace(/\s+/g, ' ').trim();
    if (text.length <= maxLength) return text;
    return `${text.slice(0, maxLength).trim()}...`;
  }

  function articleFigureHtml(post) {
    const image = postImage(post);
    const caption = post.imageCaption || post.subtitle || post.excerpt || `Featured image for ${post.title}`;

    return `
      <figure class="article-feature-image">
        <img src="${escapeHtml(image)}" alt="${escapeHtml(post.imageAlt || post.title)}">
        <figcaption>${escapeHtml(truncate(caption, 130))}</figcaption>
      </figure>
    `;
  }

  function relatedCardHtml(item) {
    const href = item.href || postHref(item);
    const target = item.href ? '' : linkTarget(item);

    return `
      <article class="related-card">
        <a href="${escapeHtml(href)}"${target} aria-label="Read ${escapeHtml(item.title)}">
          <img src="${escapeHtml(item.image || fallbackImage(item.category))}" alt="${escapeHtml(item.title)}">
          <div class="related-card-content">
            <h3>${escapeHtml(item.title)}</h3>
            <p>${escapeHtml(truncate(item.excerpt || item.content || '', 140))}</p>
            <div class="related-card-meta">
              <span>${escapeHtml(item.category || 'Articles')}</span>
            </div>
          </div>
        </a>
      </article>
    `;
  }

  function relatedArticlesHtml(post, posts) {
    const section = postSection(post);

    if (!['articles', 'elections', 'perspectives'].includes(section)) {
      return '';
    }

    const related = posts.filter(function (item) {
      return item.id !== post.id &&
        item.status === 'published' &&
        item.mediaType === 'article' &&
        postSection(item) === section;
    }).slice(0, 3);

    if (!related.length) return '';

    const heading = section === 'articles'
      ? 'Related Articles'
      : section === 'elections'
        ? 'Related Elections Stories'
        : 'Related Perspectives';

    return `
      <section class="related-section">
        <div class="container">
          <h2 class="section-title">${heading}</h2>
          <div class="related-grid">
            ${related.map(relatedCardHtml).join('')}
          </div>
        </div>
      </section>
    `;
  }

  function connectSectionHtml() {
    return `
      <section class="connect-section">
        <div class="container">
          <h2 class="section-title" style="color: black;">Connect With Us</h2>
          <div class="connect-grid">
            <div class="connect-card">
              <h3>Stay Updated</h3>
              <p>Subscribe to our newsletter for the latest insights on African digital culture, creativity, and innovation.</p>
              <div class="platform-links">
                <a href="https://theangleafrica.substack.com/?utm_source=global-search" class="platform-link" target="_blank" rel="noopener">Subscribe to Newsletter</a>
              </div>
            </div>
            <div class="connect-card">
              <h3>Listen to Our Podcast</h3>
              <p>Available on all major podcast platforms</p>
              <div class="platform-links">
                <a href="https://open.spotify.com/show/2ScSSilPfkwK0DgXZDQR07?si=c93b4312a15e4e51" class="platform-link" target="_blank" rel="noopener">Spotify</a>
                <a href="https://youtube.com/@theangle.afrika?si=TToWFrhG_6htYPEq" class="platform-link" target="_blank" rel="noopener">YouTube</a>
                <a href="https://theangleafrica.substack.com/?utm_source=global-search" class="platform-link" target="_blank" rel="noopener">Substack</a>
              </div>
            </div>
            <div class="connect-card">
              <h3>Follow Our Updates</h3>
              <p>Stay connected on social media for daily updates and community discussions</p>
              <div class="social-links">
                <a href="https://x.com/TheAngle_Afrika" target="_blank" rel="noopener"><i class="fab fa-twitter"></i></a>
                <a href="https://www.instagram.com/theangle.afrika/" target="_blank" rel="noopener"><i class="fab fa-instagram"></i></a>
                <a href="https://linkedin.com/the-angle-africa" target="_blank" rel="noopener"><i class="fab fa-linkedin-in"></i></a>
                <a href="https://www.tiktok.com/@the.angle.podcast" target="_blank" rel="noopener"><i class="fab fa-tiktok"></i></a>
                <a href="https://web.facebook.com/people/The-Angle-Africa/61569042767052/" target="_blank" rel="noopener"><i class="fab fa-facebook-f"></i></a>
              </div>
              <div class="contact-info">
                <p><i class="fas fa-map-marker-alt"></i> 41 Juta Street, Braamfontein</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function absoluteUrl(value) {
    const raw = String(value || '').trim();
    if (!raw) return window.location.href;
    if (/^data:/i.test(raw)) return raw;

    try {
      return new URL(raw, window.location.href).href;
    } catch (error) {
      return window.location.href;
    }
  }

  function upsertHeadElement(selector, tagName, attributes, textContent) {
    let element = document.head.querySelector(selector);
    if (!element) {
      element = document.createElement(tagName);
      document.head.appendChild(element);
    }

    Object.keys(attributes || {}).forEach(function (key) {
      element.setAttribute(key, attributes[key]);
    });

    if (typeof textContent === 'string') {
      element.textContent = textContent;
    }
  }

  function setMetaName(name, content) {
    upsertHeadElement(`meta[name="${name}"]`, 'meta', { name: name, content: content });
  }

  function setMetaProperty(property, content) {
    upsertHeadElement(`meta[property="${property}"]`, 'meta', { property: property, content: content });
  }

  function setArticleSeo(post, image) {
    const title = post.metaTitle || post.title || 'Article';

    const description = post.metaDescription ||
      post.excerpt || '';

    const url = new URL(
      articleDetailHref(post),
      'https://theangle.co.za/'
    ).href;

    const imageUrl = image ? absoluteUrl(image) : '';

    const socialTitle = post.socialTitle || title;
    const socialDescription = post.socialDescription || description;

    const socialImage = post.socialImage
      ? absoluteUrl(post.socialImage)
      : imageUrl;

    const publishedDate = post.publishDate ||
      post.publishedAt || '';

    const authors = Array.isArray(post.authors) && post.authors.length
      ? post.authors
      : [{ name: post.author || 'The Angle Africa' }];

    document.title = title + ' | The Angle Africa';

    setMetaName('description', description);

    const isStaging = window.location.pathname.startsWith('/');

    const robots = post.seoRobots || {};

    setMetaName('robots', isStaging
      ? 'noindex, nofollow'
      : [
          robots.index || 'index',
          robots.follow || 'follow'
        ].join(', ')
    );

    upsertHeadElement('link[rel="canonical"]', 'link', {
      rel: 'canonical',
      href: url
    });

    setMetaProperty('og:type', 'article');
    setMetaProperty('og:title', socialTitle);
    setMetaProperty('og:description', socialDescription);
    setMetaProperty('og:url', url);
    setMetaProperty('og:image', socialImage);
    setMetaProperty('og:site_name', 'The Angle Africa');

    setMetaName('twitter:card', 'summary_large_image');
    setMetaName('twitter:title', socialTitle);
    setMetaName('twitter:description', socialDescription);
    setMetaName('twitter:image', socialImage);

    upsertHeadElement(
      'script[data-admin-schema="article"]',
      'script',
      {
        type: 'application/ld+json',
        'data-admin-schema': 'article'
      },
      JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'NewsArticle',
        headline: post.title || title,
        description: description,
        image: imageUrl ? [imageUrl] : undefined,
        datePublished: publishedDate || undefined,
        dateModified: post.updatedAt || publishedDate || undefined,
        author: authors.map(author => ({
          '@type': 'Person',
          name: author.name
        })),
        publisher: {
          '@type': 'Organization',
          name: 'The Angle Africa'
        },
        mainEntityOfPage: {
          '@type': 'WebPage',
          '@id': url
        }
      })
    );
  }

  async function renderArticleDetail() {
    const detail = document.querySelector('[data-admin-article-detail]');
    if (!detail) return false;

    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    const slug = slugify(params.get('slug'));
    const loadedPost = await readPost(id || slug);
    const post = loadedPost && loadedPost.status === 'published' ? loadedPost : null;

    let relatedPosts = [];

    if (post) {
      const section = postSection(post);

      const categoryId = {
        articles: 5,
        elections: 11,
        perspectives: 12
      }[section];

      if (categoryId) {
        try {
          let page = 1;
          let totalPages = 1;

          do {
            const result =
              await window.AngleWordPress.getCategoryPosts(
                categoryId, page, 6, post.id
              );

            relatedPosts.push(
              ...result.posts.filter(item =>
                item.id !== post.id &&
                item.mediaType === 'article' &&
                postSection(item) === section
              )
            );

            totalPages = result.totalPages;
            page++;
          } while (
            relatedPosts.length < 3 &&
            page <= totalPages
          );

          relatedPosts = relatedPosts.slice(0, 3);
        } catch (error) {
          console.warn('Related articles unavailable:', error);
        }
      }
    }

    const currentPage = window.location.pathname.split('/').pop();

    const requestedSection =
      currentPage === 'ElectionArticle.html' ? 'elections' :
      currentPage === 'PerspectiveArticle.html' ? 'perspectives' :
      'articles';

    const section = post ? postSection(post) : requestedSection;
    const route = sectionDetails(section);

    if (post && ['podcast', 'shorts'].includes(section)) {
      window.location.replace(postHref(post));
      return true;
    }

    if (post && currentPage !== route.detail) {
      window.location.replace(postHref(post));
      return true;
    }

    document.querySelectorAll('nav a').forEach(function (link) {
      const href = link.getAttribute('href') || '';
      const page = href.split('?')[0].split('/').pop();

      if (['Articles.html', 'Elections.html',
           'Perspectives.html'].includes(page)) {
        link.classList.toggle('active', page === route.page);

        if (page === route.page) {
          link.setAttribute('aria-current', 'page');
        } else {
          link.removeAttribute('aria-current');
        }
      }
    });

    if (!post) {
      detail.innerHTML = `
        <div class="article-container">
          <p class="article-kicker">Article unavailable</p>
          <h1>We could not find this published article.</h1>
          <p class="article-intro">It may have been unpublished or removed from the admin posts.</p>
          <a class="article-back-link" href="${route.page}">Back to ${route.label}</a>
        </div>
      `;
      document.title = 'Article unavailable | The Angle Africa';
      return true;
    }

    const image = postImage(post);
    setArticleSeo(post, image);
    detail.innerHTML = `
      <section class="hero-section">
        <img class="hero-bg-image" src="${escapeHtml(image)}" alt="">
        <div class="hero-content">
          <span class="hero-category">${escapeHtml(post.category || 'Articles')}</span>
          <h1 class="hero-title">${escapeHtml(post.title)}</h1>
          <div class="hero-meta">
            <div class="hero-author">
              <span>By ${escapeHtml(post.author || 'The Angle Africa')}</span>
            </div>
            <div class="hero-date">
              <i class="far fa-calendar"></i>
              <span>${escapeHtml(post.date || '')}</span>
            </div>
          </div>
        </div>
      </section>
      <section class="article-section">
        <div class="article-container">
          <a class="back-button" href="${route.page}"><i class="fas fa-arrow-left"></i> Back to ${route.label}</a>
          <div class="hero-meta" style="justify-content: flex-start; color: var(--text-light); margin-bottom: 24px;">
            <div class="hero-author">
              <span><strong>${escapeHtml(post.author)}</strong></span>
            </div>
            <div class="hero-date">
              <i class="far fa-calendar"></i>
              <span>${escapeHtml(post.date || '')}</span>
            </div>
          </div>
          ${post.source !== 'wordpress' && post.excerpt ? `<div class="article-intro">${escapeHtml(post.excerpt)}</div>` : ''}
          ${post.pdfData ? `<p><a href="${escapeHtml(post.pdfData)}" target="_blank" rel="noopener">Open attached PDF: ${escapeHtml(post.pdfName || 'PDF')}</a></p>` : ''}
          ${tagHtml(post)}
          ${post.source !== 'wordpress' ? articleFigureHtml(post) : ''}
          ${youtubeEmbedHtml(post)}
          <div class="article-copy">${post.source === 'wordpress'
            ? (window.DOMPurify
                ? window.DOMPurify.sanitize(post.contentHtml || '', {
                    USE_PROFILES: { html: true },
                    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
                    FORBID_ATTR: ['style']
                  })
                : paragraphHtml(
                    new DOMParser()
                      .parseFromString(post.contentHtml || '', 'text/html')
                      .body.textContent || ''
                  ))
            : paragraphHtml(post.content || post.excerpt || '')}</div>
          ${authorCardHtml(post)}
        </div>
      </section>
      ${relatedArticlesHtml(post, relatedPosts)}
      ${connectSectionHtml()}
    `;
    return true;
  }

  function setText(selector, value) {
    const element = document.querySelector(selector);
    if (element && value) element.textContent = value;
  }

  function renderMainStory(posts) {
    const heroTitle = document.querySelector('[data-homepage-hero-title]');
    if (!heroTitle) return;

    const eligible = (posts || []).filter(function (post) {
      return post.source === 'wordpress' &&
        post.status === 'published' &&
        !['podcast', 'podcasts', 'shorts', 'short'].includes(
          String(post.category || '').toLowerCase()
        );
    });

    const mainPost = eligible.find(function (post) {
      return post.sticky === true;
    }) || eligible[0];
    if (!mainPost) return;

    const image = mainPost.image || fallbackImage(mainPost.category);
    const heroImage = document.querySelector('[data-homepage-hero-image]');
    const heroLink = document.querySelector('[data-homepage-hero-link]');

    setText('[data-homepage-hero-category]', mainPost.category || 'Articles');
    setText('[data-homepage-hero-kicker]', mainPost.tagNames && mainPost.tagNames[0] ? mainPost.tagNames[0] : 'Featured Analysis');
    setText('[data-homepage-hero-title]', mainPost.title);
    setText('[data-homepage-hero-author]', mainPost.author || 'The Angle');
    setText('[data-homepage-hero-date]', mainPost.date || '');
    setText('[data-homepage-hero-excerpt]', mainPost.excerpt || mainPost.content || '');

    if (heroImage && image) {
      heroImage.style.backgroundImage = `url('${image.replace(/'/g, "\\'")}')`;
      heroImage.setAttribute('aria-label', mainPost.imageAlt || mainPost.title || 'Featured story image');
    }

    if (heroLink) {
      heroLink.setAttribute('href', postHref(mainPost));
      if (linkTarget(mainPost)) {
        heroLink.setAttribute('target', '_blank');
        heroLink.setAttribute('rel', 'noopener');
      } else {
        heroLink.removeAttribute('target');
        heroLink.removeAttribute('rel');
      }
    }
  }

  function renderHomepageSidebar(posts) {
    const sidebar = document.querySelector('[data-homepage-sidebar]');
    if (!sidebar) return;

    const eligible = (posts || []).filter(function (post) {
      return post.source === 'wordpress' &&
        post.status === 'published' &&
        !['podcast', 'podcasts', 'short', 'shorts'].includes(
          String(post.category || '').toLowerCase()
        );
    });

    const mainPost = eligible.find(function (post) {
      return post.sticky === true;
    }) || eligible[0];

    const stories = eligible.filter(function (post) {
      return !mainPost || post.id !== mainPost.id;
    }).slice(0, 3);

    sidebar.innerHTML = stories.map(function (post) {
      return `
        <div class="sidebar-item">
          <div class="sidebar-category">${escapeHtml(post.category || 'Articles')}</div>
          <h3 class="sidebar-title">${escapeHtml(post.title)}</h3>
          <div class="sidebar-meta">${escapeHtml(post.author || 'The Angle')}</div>
          <p style="margin-top:8px;color:var(--text-light);">${escapeHtml(post.excerpt || '')}</p>
          <a href="${escapeHtml(postHref(post))}" class="read-more" style="display:inline-block;margin-top:10px;">Read →</a>
        </div>
      `;
    }).join('');
  }

  function tagMatches(post, tag) {
    const tagIds = postTagIds(post);
    return tagIds.some(function (tagId) {
      return tagId === tag.id || tagId === tag.slug || tagId === tag.name;
    });
  }

  function renderWordPressRibbon(tags) {
    const track = document.querySelector('.ribbon-track');
    if (!track) return;

    track.replaceChildren();

    const activeTags = tags.filter(tag => tag.count > 0);

    activeTags.concat(activeTags).forEach(function (tag) {
      const link = document.createElement('a');
      link.href = '#tag-' + encodeURIComponent(tag.slug);
      link.textContent = tag.name;
      track.appendChild(link);
    });
  }

  function renderTagSections(posts, tags) {
    const target = document.querySelector('[data-admin-content="tag-sections"]');
    if (!target || !Array.isArray(tags) || !tags.length) return;

    const sections = tags.map(function (tag) {
      const taggedPosts = posts.filter(function (post) {
        return tagMatches(post, tag);
      }).slice(0, 3);
      if (!taggedPosts.length) return '';

      return `
        <section class="tag-section" id="tag-${escapeHtml(tag.slug || tag.id)}">
          <div class="container">
            <div class="section-header">
              <h2 class="section-title">${escapeHtml(tag.name)}</h2>
              <a href="Articles.html" class="view-all">View All Stories</a>
            </div>
            <div class="stories-grid">
              ${taggedPosts.map(createStoryCard).join('')}
            </div>
          </div>
        </section>
      `;
    }).join('');

    target.innerHTML = sections;
  }

  function isRegularArticle(post) {
    const ids = (post.categoryIds || []).map(Number);

    const categories = (post.categories || [post.category])
      .map(name => String(name || '').toLowerCase().trim());

    const excluded = [
      'elections', 'perspectives', 'policy',
      'podcast', 'podcasts', 'short', 'shorts'
    ];

    return post.source === 'wordpress' &&
      post.status === 'published' &&
      post.mediaType === 'article' &&
      ids.includes(5) &&
      !ids.some(id => [9, 10, 11, 12, 13].includes(id)) &&
      !categories.some(name => excluded.includes(name));
  }

  async function renderPaginatedListing(
    grid,
    categoryId,
    section
  ) {
    const perPage = 12;

    let page = 1;
    let totalPages = 1;
    let loading = false;

    const displayed = new Set();

    const controls = document.createElement('div');
    controls.style.cssText =
      'text-align:center;margin:32px 0;';

    const button = document.createElement('button');

    button.type = 'button';
    button.textContent = 'Load More';
    button.hidden = true;

    button.style.cssText = `
      background:#762b2b;
      color:#fff;
      border:0;
      border-radius:30px;
      padding:14px 32px;
      font-size:15px;
      font-weight:600;
      cursor:pointer;
    `;

    const status = document.createElement('p');
    status.setAttribute('role', 'status');

    controls.append(button, status);
    grid.after(controls);

    grid.replaceChildren();

    async function loadPage() {
      if (loading) return;

      loading = true;
      button.disabled = true;
      button.textContent = 'Loading...';
      status.textContent = 'Loading articles...';

      try {
        do {
          const result =
            await window.AngleWordPress.getCategoryPosts(
              categoryId,
              page,
              perPage
            );

          totalPages = result.totalPages;

          const posts = result.posts.filter(post => {
            if (displayed.has(post.id)) return false;

            if (section === 'articles') {
              return isRegularArticle(post);
            }

            return post.mediaType === 'article' &&
              postSection(post) === section;
          });

          posts.forEach(post => displayed.add(post.id));

          grid.insertAdjacentHTML(
            'beforeend',
            posts.map(createArticleCard).join('')
          );

          page++;

          if (posts.length) break;

        } while (page <= totalPages);

        status.textContent = displayed.size
          ? ''
          : 'No published articles in this category yet.';

        button.hidden = page > totalPages;

      } catch (error) {
        console.error('Article loading failed:', error);

        status.textContent =
          'Unable to load articles. Please try again.';

        button.hidden = false;

      } finally {
        loading = false;
        button.disabled = false;
        button.textContent = 'Load More';
      }
    }

    button.addEventListener('click', loadPage);

    await loadPage();
  }

  async function renderWordPressHomepage() {
    const wp = window.AngleWordPress;

    function isEligibleStory(post) {
      return post.source === 'wordpress' &&
        post.status === 'published' &&
        post.mediaType === 'article' &&
        ['articles', 'elections', 'perspectives']
          .includes(postSection(post));
    }

    function fillSection(selector, posts, renderer, message) {
      const grid = document.querySelector(selector);

      if (!grid) return;

      grid.innerHTML = posts.length
        ? posts.map(renderer).join('')
        : '<p role="status">' + escapeHtml(message) + '</p>';
    }

    async function retrieve(options, filter, limit) {
      const posts = [];
      let page = 1;
      let totalPages = 1;

      do {
        const result = await wp.getFilteredPosts({
          ...options,
          page
        });

        posts.push(...result.posts.filter(filter));
        totalPages = result.totalPages;
        page++;

      } while (
        posts.length < limit &&
        page <= totalPages
      );

      return posts.slice(0, limit);
    }

    async function loadHero() {
      const options = {
        categories: [5, 11, 12],
        excludeCategories: [9, 10],
        limit: 4
      };

      const [sticky, recent] = await Promise.all([
        retrieve(
          {...options, sticky: true},
          isEligibleStory,
          1
        ),
        retrieve(options, isEligibleStory, 4)
      ]);

      const stories = Array.from(
        new Map(
          [...sticky, ...recent].map(post => [post.id, post])
        ).values()
      );

      if (stories.length) {
        renderMainStory(stories);
        renderHomepageSidebar(stories);
        document.body.classList.add('wp-hero-ready');
      } else {
        setText(
          '[data-homepage-hero-title]',
          'No published stories yet.'
        );

        setText(
          '[data-homepage-sidebar]',
          'No additional stories yet.'
        );
      }
    }

    async function loadFeatured() {
      const posts = await retrieve({
        categories: [5],
        excludeCategories: [9, 10, 11, 12, 13],
        limit: 6
      }, isRegularArticle, 6);

      fillSection(
        '[data-admin-content="featured"]',
        posts,
        createStoryCard,
        'No published articles yet.'
      );
    }

    async function loadElections() {
      const posts = await retrieve({
        categories: [11],
        excludeCategories: [9, 10],
        limit: 3
      }, post => postSection(post) === 'elections', 3);

      fillSection(
        '[data-admin-content="homepage-elections"]',
        posts,
        createStoryCard,
        'No published election stories yet.'
      );
    }

    async function loadPerspectives() {
      const posts = await retrieve({
        categories: [12],
        excludeCategories: [9, 10, 11],
        limit: 4
      }, post => postSection(post) === 'perspectives', 4);

      const grid = document.querySelector(
        '[data-admin-content="homepage-perspectives"]'
      );

      if (!grid) return;

      grid.replaceChildren();

      if (!posts.length) {
        grid.textContent = 'No published perspectives yet.';
        return;
      }

      posts.forEach(post => {
        const item = document.createElement('a');

        item.className = 'perspective-item';
        item.href = postHref(post);
        item.style.textDecoration = 'none';
        item.style.color = 'inherit';

        const image = document.createElement('div');
        image.className = 'perspective-image';

        image.style.backgroundImage =
          'url(' + JSON.stringify(postImage(post)) + ')';

        const content = document.createElement('div');
        content.className = 'perspective-content';

        const title = document.createElement('h3');
        title.className = 'perspective-title';
        title.textContent = post.title;

        const author = document.createElement('div');
        author.className = 'perspective-meta';
        author.textContent = post.author || 'The Angle';

        content.append(title, author);
        item.append(image, content);
        grid.appendChild(item);
      });
    }

    async function loadPodcasts() {
      const posts = await retrieve({
        categories: [9],
        limit: 4
      }, post =>
        post.mediaType === 'podcast' &&
        youtubeVideoId(postVideoUrl(post)),
        4
      );

      fillSection(
        '[data-admin-content="podcasts"]',
        posts,
        createPodcastVideoCard,
        'No published podcasts yet.'
      );
    }

    async function loadTags() {
      const tags = (await wp.getTags())
        .filter(tag => tag.count > 0);

      renderWordPressRibbon(tags);

      const posts = [];

      for (const tag of tags) {
        const tagged = await retrieve({
          tags: [tag.id],
          limit: 3
        }, () => true, 3);

        posts.push(...tagged);
      }

      renderTagSections(
        Array.from(
          new Map(posts.map(post => [post.id, post])).values()
        ),
        tags
      );
    }

    async function safeLoad(name, selector, task) {
      try {
        await task();
      } catch (error) {
        console.error(name + ' loading failed:', error);

        const target = document.querySelector(selector);

        if (target) {
          target.textContent =
            'Unable to load content. Please refresh.';
        }
      }
    }

    await Promise.all([
      safeLoad(
        'Main story',
        '[data-homepage-hero-title]',
        loadHero
      ),
      safeLoad(
        'Featured articles',
        '[data-admin-content="featured"]',
        loadFeatured
      ),
      safeLoad(
        'Elections',
        '[data-admin-content="homepage-elections"]',
        loadElections
      ),
      safeLoad(
        'Perspectives',
        '[data-admin-content="homepage-perspectives"]',
        loadPerspectives
      ),
      safeLoad(
        'Podcasts',
        '[data-admin-content="podcasts"]',
        loadPodcasts
      ),
      safeLoad(
        'Tags',
        '[data-admin-content="tag-sections"]',
        loadTags
      )
    ]);

    console.log('WordPress homepage loading completed.');
  }

  async function render() {
    if (await renderArticleDetail()) return;

    if (document.querySelector('[data-homepage-hero-title]')) {
      await renderWordPressHomepage();
      return;
    }

    const listings = [
      {
        selector: '[data-admin-content="articles"]',
        categoryId: 5,
        section: 'articles'
      },
      {
        selector: '[data-admin-content="category-elections"]',
        categoryId: 11,
        section: 'elections'
      },
      {
        selector: '[data-admin-content="category-perspectives"]',
        categoryId: 12,
        section: 'perspectives'
      }
    ];

    for (const listing of listings) {
      const grid = document.querySelector(listing.selector);

      if (grid) {
        await renderPaginatedListing(
          grid,
          listing.categoryId,
          listing.section
        );

        return;
      }
    }

  }

  document.addEventListener('DOMContentLoaded', render);
})();
