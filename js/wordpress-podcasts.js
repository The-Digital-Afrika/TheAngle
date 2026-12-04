(function () {
  'use strict';
  async function loadPodcasts() {
    const grid = document.getElementById('podcast-episodes-grid');
    const latest = document.querySelector('.latest-episode');
    if (!grid || !latest) return;
    grid.textContent = 'Loading episodes...';
    try {
      const posts = (await window.AngleWordPress.getPosts())
        .filter(post => post.mediaType === 'podcast' && /^[A-Za-z0-9_-]{11}$/.test(post.videoId || ''))
        .sort(window.AngleWordPress.comparePublished);
      grid.replaceChildren();
      if (!posts.length) { grid.textContent = 'No published podcast episodes yet.'; return; }
      function configure(button, post) {
        button.dataset.videoId = post.videoId;
        button.dataset.videoTitle = post.title;
        button.dataset.videoDescription = post.excerpt;
      }
      const first = posts[0];
      latest.querySelector('.latest-title').textContent = first.title;
      latest.querySelector('.latest-description').textContent = first.excerpt;
      latest.querySelector('.latest-thumbnail').style.backgroundImage = 'url(' + JSON.stringify(first.image || 'https://i.ytimg.com/vi/' + first.videoId + '/hqdefault.jpg') + ')';
      configure(latest.querySelector('button'), first);
      latest.hidden = false;
      posts.slice(1).forEach(post => {
        const card = document.createElement('article');
        card.className = 'episode-card';
        card.innerHTML = '<div class="episode-image"><div class="episode-category">Podcast</div></div><div class="episode-content"><h3 class="episode-title"></h3><div class="episode-meta"><span class="episode-host"></span> <span class="episode-date"></span></div><p class="episode-excerpt"></p><button class="listen-now" type="button">Play Episode</button></div>';
        card.querySelector('.episode-image').style.backgroundImage = 'url(' + JSON.stringify(post.image || 'https://i.ytimg.com/vi/' + post.videoId + '/hqdefault.jpg') + ')';
        card.querySelector('.episode-title').textContent = post.title;
        card.querySelector('.episode-host').textContent = post.author;
        card.querySelector('.episode-date').textContent = post.originalDateUnknown ? '' : post.date;
        card.querySelector('.episode-excerpt').textContent = post.excerpt;
        configure(card.querySelector('button'), post);
        grid.appendChild(card);
      });
      const requested = new URLSearchParams(window.location.search).get('video');
      if (requested && /^[A-Za-z0-9_-]{11}$/.test(requested)) {
        const button = Array.from(document.querySelectorAll('[data-video-id]')).find(item => item.dataset.videoId === requested);
        if (button) button.click();
      }
    } catch (error) {
      console.error('WordPress podcast loading failed:', error);
      grid.textContent = 'Unable to load podcast episodes.';
    }
  }
  document.addEventListener('DOMContentLoaded', loadPodcasts);
})();
