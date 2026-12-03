(function () {
  'use strict';

  async function loadVideos() {
    const podcastGrid = document.getElementById(
      'podcast-episodes-grid'
    );

    const shortsGrid = document.querySelector(
      '[data-media-section="short"] .episodes-grid'
    );

    const latest = document.querySelector('.latest-episode');

    if (!podcastGrid || !shortsGrid || !latest) return;

    latest.dataset.available = 'false';
    latest.hidden = true;

    podcastGrid.textContent = 'Loading episodes...';
    shortsGrid.textContent = 'Loading shorts...';

    function thumbnail(post) {
      return 'https://i.ytimg.com/vi/' +
        post.videoId + '/hqdefault.jpg';
    }

    function createCard(post) {
      const isShort = post.mediaType === 'short';

      const card = document.createElement('article');
      card.className = 'episode-card';
      card.dataset.mediaType = post.mediaType;

      card.innerHTML = `
        <div class="episode-image">
          <div class="episode-category"></div>
        </div>
        <div class="episode-content">
          <h3 class="episode-title"></h3>
          <div class="episode-meta">
            <span class="episode-host"></span>
            <span class="episode-date"></span>
          </div>
          <p class="episode-excerpt"></p>
          <button class="listen-now" type="button"></button>
        </div>
      `;

      card.querySelector('.episode-image')
        .style.backgroundImage = `url("${thumbnail(post)}")`;

      card.querySelector('.episode-category').textContent =
        isShort ? 'Short' : 'Podcast';

      card.querySelector('.episode-title').textContent =
        post.title;

      card.querySelector('.episode-host').textContent =
        post.author;

      const episodeDate =
        card.querySelector('.episode-date');

      episodeDate.textContent =
        post.originalDateUnknown ? '' : post.date;

      episodeDate.hidden = post.originalDateUnknown;

      card.querySelector('.episode-excerpt').textContent =
        post.excerpt;

      const button = card.querySelector('button');
      button.textContent = isShort ? 'Play Short' : 'Play Episode';
      button.dataset.videoId = post.videoId;
      button.dataset.videoTitle = post.title;
      button.dataset.videoDescription = post.excerpt;

      card.addEventListener('click', event => {
        if (!event.target.closest('button, a')) button.click();
      });

      return card;
    }

    function fillGrid(grid, posts, emptyMessage) {
      grid.replaceChildren();

      if (!posts.length) {
        grid.textContent = emptyMessage;
        return;
      }

      posts.forEach(post => grid.appendChild(createCard(post)));
    }

    try {

    async function loadCategory(categoryId) {
      const wp = window.AngleWordPress;

      const first = await wp.getCategoryPosts(
        categoryId, 1, 100
      );

      const posts = [...first.posts];

      for (let page = 2; page <= first.totalPages; page++) {
        const result = await wp.getCategoryPosts(
          categoryId, page, 100
        );

        posts.push(...result.posts);
      }

      return posts;
    }

    const [podcastPosts, shortPosts] = await Promise.all([
      loadCategory(9),
      loadCategory(10)
    ]);

    const posts = Array.from(
      new Map(
        [...podcastPosts, ...shortPosts].map(
          post => [post.id, post]
        )
      ).values()
    );


      const videos = posts.filter(post =>
        /^[A-Za-z0-9_-]{11}$/.test(post.videoId || '')
      ).sort((a, b) => {
        const aArchived = a.archiveOrder > 0;
        const bArchived = b.archiveOrder > 0;

        if (aArchived && bArchived) {
          return a.archiveOrder - b.archiveOrder;
        }

        if (aArchived !== bArchived) {
          return aArchived ? 1 : -1;
        }

        return new Date(b.publishedAt) -
          new Date(a.publishedAt);
      });

      const podcasts = videos.filter(
        post => post.mediaType === 'podcast'
      );

      const shorts = videos.filter(
        post => post.mediaType === 'short'
      );

      fillGrid(
        podcastGrid,
        podcasts.slice(1),
        podcasts.length
          ? 'No additional episodes yet.'
          : 'No published podcast episodes yet.'
      );

      fillGrid(
        shortsGrid,
        shorts,
        'No published shorts yet.'
      );

      if (podcasts.length) {
        const post = podcasts[0];

        latest.querySelector('.latest-title').textContent =
          post.title;

        latest.querySelector('.latest-description').textContent =
          post.excerpt;

        latest.querySelector('.latest-thumbnail')
          .style.backgroundImage = `url("${thumbnail(post)}")`;

        const button = latest.querySelector('.listen-now');

        button.dataset.videoId = post.videoId;
        button.dataset.videoTitle = post.title;
        button.dataset.videoDescription = post.excerpt;

        latest.dataset.available = 'true';

        latest.hidden = !document.querySelector(
          '[data-filter="podcast"].active'
        );
      }

      console.log('WordPress video integration:', {
        podcasts: podcasts.length,
        shorts: shorts.length
      });

    } catch (error) {
      console.error('WordPress video loading failed:', error);
      podcastGrid.textContent = 'Unable to load episodes.';
      shortsGrid.textContent = 'Unable to load shorts.';
    }
  }

  document.addEventListener('DOMContentLoaded', loadVideos);
})();
