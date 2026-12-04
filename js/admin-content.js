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

  async function readPost(idOrSlug, lookupType) {
    if (!window.AngleWordPress) {
      throw new Error('WordPress adapter is not loaded.');
    }

    return await window.AngleWordPress.getPost(idOrSlug, lookupType);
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
    if (post && post.mediaType === 'podcast' && /^[A-Za-z0-9_-]{11}$/.test(post.videoId || '')) return 'https://i.ytimg.com/vi/' + post.videoId + '/hqdefault.jpg';
    return fallbackImage(post && post.category);
  }

  function isExternalUrl(value) {
    return /^https?:\/\//i.test(String(value || '').trim());
  }

  function hasYoutubeUrl(value) {
    return Boolean(youtubeVideoId(value));
  }

  function validSlug(value) {
    return typeof value === 'string' && /^[a-z0-9-]{1,200}$(?![\s\S])/.test(value);
  }

  function articleDetailHref(post) {
    const section = postSection(post || {});

    if (section === 'podcast') {
      return 'Podcast.html?video=' + encodeURIComponent(post.videoId || '');
    }

    if (section === 'shorts') {
      return 'Podcast.html?tab=short';
    }

    const route = sectionDetails(section);

    if (post && validSlug(post.slug)) {
      return route.detail + '?slug=' + encodeURIComponent(post.slug);
    }

    return '#';
  }

  function postSection(post) {
    // Keep the same priority as article-seo-production.php, based on IDs,
    // not translated, renamed, missing or reordered embedded category names.
    const ids = (post.categoryIds || []).map(Number);
    if (ids.includes(10)) return 'shorts';
    if (ids.includes(9)) return 'podcast';
    if (ids.includes(11)) return 'elections';
    if (ids.includes(12)) return 'perspectives';
    if (ids.includes(13)) return 'policy';
    return 'articles';
  }

  function sectionDetails(section) {
    const sections = {
      elections: {
        page: 'Perspectives.html',
        detail: 'ElectionArticle.html',
        label: 'Perspectives'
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
        return 'Podcast.html?video=' + encodeURIComponent(post.videoId || '');
      }

      if (section === 'shorts') {
        return 'Podcast.html?tab=short';
      }

      const route = sectionDetails(section);

      if (validSlug(post.slug)) return route.detail + '?slug=' + encodeURIComponent(post.slug);
      return '#';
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
          <p class="story-excerpt">${escapeHtml(truncate(post.excerpt || post.content, 150))}</p>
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
          <p class="article-excerpt">${escapeHtml(truncate(post.excerpt || post.content, 150))}</p>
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

  function robotsDirective(robots, hostname) {
    if (!['theangle.co.za', 'www.theangle.co.za'].includes(String(hostname || '').toLowerCase())) {
      return 'noindex, nofollow';
    }
    if (robots == null) return 'index, follow';
    if (typeof robots !== 'object' || (Array.isArray(robots) && robots.length)) return 'noindex, nofollow';
    return [['index', 'noindex'], ['follow', 'nofollow']].map(([positive, negative]) => {
      if (!Object.prototype.hasOwnProperty.call(robots, positive)) return positive;
      const value = typeof robots[positive] === 'string' ? robots[positive].trim().toLowerCase() : '';
      return value === positive ? positive : negative;
    }).join(', ');
  }

  function setRobots(content, preserveServer) {
    const tags = Array.from(document.head.querySelectorAll('meta[name]'))
      .filter(tag => String(tag.getAttribute('name') || '').toLowerCase() === 'robots');
    const serverTag = tags.find(tag => tag.getAttribute('data-angle-seo') === 'server');
    const primary = (preserveServer && serverTag) || tags[0];
    if (primary) {
      tags.filter(tag => tag !== primary).forEach(tag => tag.remove());
      if (!(preserveServer && serverTag)) primary.setAttribute('content', content);
    } else {
      setMetaName('robots', content);
    }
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

    const production = ['theangle.co.za', 'www.theangle.co.za']
      .includes(String(window.location.hostname || '').toLowerCase());
    setRobots(robotsDirective(post.seoRobots, window.location.hostname), production);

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
    const slug = params.get('slug');
    // A supplied slug is used verbatim, with the same validation as PHP.
    const lookup = params.has('slug') ? (validSlug(slug) ? slug : '') : (/^wp-\d+$/.test(id || '') ? id : '');
    let loadedPost = null;
    try {
      loadedPost = lookup ? await readPost(lookup, params.has('slug') ? 'slug' : 'id') : null;
    } catch (error) {
      console.error('Article loading failed:', error);
    }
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
          let hasMore = false;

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

            hasMore = result.hasMore;
            page++;
          } while (relatedPosts.length < 3 && hasMore && page <= 10000);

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
      setRobots('noindex, nofollow', false);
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

    return post.source === 'wordpress' &&
      post.status === 'published' &&
      post.mediaType === 'article' &&
      ids.includes(5) &&
      !ids.some(id => [9, 10, 11, 12, 13].includes(id));
  }

  async function renderPaginatedListing(grid, categoryId, section) {
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = 'Load More'; button.className = 'listing-more'; button.hidden = true;
    grid.after(button, status); grid.textContent = 'Loading articles...';
    try {
      const all = await window.AngleWordPress.getPosts();
      const posts = all.filter(post => section === 'articles' ? isRegularArticle(post) :
        post.mediaType === 'article' && ['elections', 'perspectives'].includes(postSection(post)))
        .sort(window.AngleWordPress.comparePublished);
      grid.replaceChildren(); let offset = 0;
      function next() {
        grid.insertAdjacentHTML('beforeend', posts.slice(offset, offset + 12).map(createArticleCard).join(''));
        offset += 12; button.hidden = offset >= posts.length;
        status.textContent = posts.length ? '' : 'No published articles in this category yet.';
      }
      button.addEventListener('click', next); next();
    } catch (error) { console.error('Article loading failed:', error); grid.textContent = ''; status.textContent = 'Unable to load articles. Please refresh.'; }
  }

  async function renderWordPressHomepage() {
    const wp = window.AngleWordPress;
    const selectors = ['[data-homepage-hero-title]', '[data-admin-content="featured"]', '[data-admin-content="homepage-perspectives"]', '[data-admin-content="podcasts"]'];
    try {
      const posts = (await wp.getPosts()).sort((a, b) =>
        wp.comparePublished(a, b) || Number(String(b.id).replace(/^wp-/, '')) - Number(String(a.id).replace(/^wp-/, '')));
      const eligible = posts.filter(post => post.source === 'wordpress' && post.status === 'published' &&
        (post.mediaType === 'article' ||
        (post.mediaType === 'podcast' && /^[A-Za-z0-9_-]{11}$/.test(post.videoId || ''))));
      const featured = [...eligible.filter(p => p.sticky), ...eligible.filter(p => !p.sticky)].slice(0, 3);
      const used = new Set(featured.map(p => p.id));
      function take(filter, count) { const result = eligible.filter(p => !used.has(p.id) && filter(p)).slice(0, count); result.forEach(p => used.add(p.id)); return result; }
      const main = featured[0];
      if (main) {
        setText('[data-homepage-hero-category]', main.mediaType === 'podcast' ? 'Podcast' : main.category);
        setText('[data-homepage-hero-kicker]', 'Featured');
        setText('[data-homepage-hero-title]', main.title); setText('[data-homepage-hero-author]', main.author);
        setText('[data-homepage-hero-date]', main.originalDateUnknown ? '' : main.date);
        setText('[data-homepage-hero-excerpt]', truncate(main.excerpt, 190));
        const image = document.querySelector('[data-homepage-hero-image]');
        image.style.backgroundImage = 'url(' + JSON.stringify(postImage(main)) + ')'; image.setAttribute('aria-label', main.title);
        const heroLink = document.querySelector('[data-homepage-hero-link]');
        heroLink.href = postHref(main);
        heroLink.textContent = main.mediaType === 'podcast' ? 'Watch Podcast' : 'Read Story';
        const heroCard = heroLink.closest('.hero-main');
        if (heroCard) {
          heroCard.style.cursor = 'pointer';
          heroCard.addEventListener('click', event => { if (!event.target.closest('a')) window.location.href = heroLink.href; });
        }
        document.body.classList.add('wp-hero-ready');
      } else setText('[data-homepage-hero-title]', 'No published stories yet.');
      document.querySelector('[data-homepage-sidebar]').innerHTML = featured.slice(1).map(p =>
        '<article class="sidebar-item"><div class="sidebar-category">' + escapeHtml(p.mediaType === 'podcast' ? 'Podcast' : p.category) + '</div><h2 class="sidebar-title">' + escapeHtml(p.title) + '</h2><div class="sidebar-meta">' + escapeHtml(p.author || 'The Angle') + (p.originalDateUnknown || !p.date ? '' : ' ? ' + escapeHtml(p.date)) + '</div><p class="sidebar-excerpt">' + escapeHtml(truncate(p.excerpt, 140)) + '</p><a class="read-more" href="' + escapeHtml(postHref(p)) + '">Read</a></article>').join('');
      function fill(selector, items, renderer, empty) { document.querySelector(selector).innerHTML = items.length ? items.map(renderer).join('') : '<p role="status">' + empty + '</p>'; }
      const availableArticles = eligible.filter(p => !used.has(p.id) && isRegularArticle(p));
      const articleRow = availableArticles.length >= 3 ? take(isRegularArticle, 3) : [];
      fill('[data-admin-content="featured"]', articleRow, createStoryCard, 'Explore all published articles on the Articles page.');
      fill('[data-admin-content="homepage-perspectives"]', take(p => p.mediaType === 'article' && ['elections','perspectives'].includes(postSection(p)), 3), createStoryCard, 'No more published perspectives yet.');
      fill('[data-admin-content="podcasts"]', take(p => p.mediaType === 'podcast', 3), createPodcastVideoCard, 'No more published podcasts yet.');
    } catch (error) {
      console.error('Homepage content loading failed:', error);
      selectors.forEach(selector => { const node = document.querySelector(selector); if (node) node.textContent = 'Unable to load content. Please refresh.'; });
    }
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
