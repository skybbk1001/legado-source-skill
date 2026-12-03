const config = {
  bookSourceUrl: "https://example.com",
  bookSourceName: "示例 JS 源",
  bookSourceType: 0,
  bookSourceGroup: "示例",
  exploreUrl: [
    { title: "热门", url: "https://example.com/hot" },
  ],
};

function search(key, page) {
  const html = java.ajax(`https://example.com/search?q=${java.encodeURI(key)}&p=${page}`);
  const doc = org.jsoup.Jsoup.parse(html);
  const items = [];
  for (const el of doc.select("div.item")) {
    const title = String(el.select("a.title").text()).trim();
    const bookUrl = String(el.select("a").attr("abs:href")).trim();
    if (title && bookUrl) {
      items.push({ name: title, bookUrl });
    }
  }
  return items;
}

function explore(url, page) {
  return search("", page);
}

function getBookInfo(book) {
  return {
    tocUrl: book.bookUrl,
  };
}

function getChapters(book) {
  const html = java.ajax(book.tocUrl);
  const doc = org.jsoup.Jsoup.parse(html);
  const chapters = [];
  for (const el of doc.select("ul.chapters li a")) {
    chapters.push({
      title: String(el.text()).trim(),
      url: String(el.attr("href")).trim(),
    });
  }
  return chapters;
}

function getContent(chapter, book, nextChapterUrl) {
  const html = java.ajax(chapter.url);
  return java.htmlFormat(html, chapter.url);
}
