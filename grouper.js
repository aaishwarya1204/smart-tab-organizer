// Valid colors supported by Chrome's native Tab Groups API
const CHROME_GROUP_COLORS = [
  "blue",
  "purple",
  "cyan",
  "green",
  "orange",
  "pink",
  "red",
  "yellow",
  "grey"
];

// Common filler words we ignore when extracting keywords
const STOP_WORDS = new Set([
  "the", "and", "for", "with", "from", "that", "this", "your", "have",
  "into", "about", "how", "what", "why", "when", "where", "who", "are",
  "was", "were", "will", "can", "all", "not", "but", "out", "you", "our",
  "online", "free", "home", "page", "index", "login", "sign", "official",
  "www", "com", "org", "net", "edu", "gov", "html", "php", "asp", "http",
  "https", "new", "tab", "watch", "best", "top", "guide", "india"
]);

// Layer 1: Built-in topic rules so related concepts group together
// even when tabs are on completely different websites
const TOPIC_RULES = {
  "Databases & SQL": [
    "sql", "dbms", "database", "databases", "mysql", "postgres", "postgresql",
    "mongodb", "nosql", "sqlite", "oracle", "normalization", "schema", "query",
    "rdbms", "joins", "table"
  ],
  "Web Development": [
    "html", "css", "javascript", "js", "react", "nextjs", "vue", "angular",
    "node", "nodejs", "frontend", "backend", "dom", "api", "mdn", "tailwind",
    "typescript", "chrome", "extension", "manifest"
  ],
  "Python & Data": [
    "python", "pandas", "numpy", "jupyter", "matplotlib", "scipy", "flask",
    "django", "scikit", "sklearn", "dataset", "kaggle", "analytics"
  ],
  "AI & Machine Learning": [
    "ai", "ml", "machine", "learning", "neural", "deep", "llm", "gpt",
    "gemini", "claude", "openai", "transformer", "model", "prompt", "nlp"
  ],
  "Entertainment": [
    "netflix", "youtube", "spotify", "primevideo", "hotstar", "disney",
    "movies", "movie", "shows", "music", "trailer", "stream", "anime", "twitch"
  ],
  "Shopping": [
    "amazon", "flipkart", "myntra", "ebay", "cart", "checkout", "price",
    "buy", "shop", "store", "deals", "order", "product"
  ],
  "Social & Mail": [
    "gmail", "mail", "inbox", "outlook", "whatsapp", "discord", "slack",
    "reddit", "instagram", "twitter", "linkedin", "facebook", "telegram"
  ],
  "Docs & Study": [
    "docs", "sheets", "slides", "notion", "wikipedia", "coursera", "udemy",
    "leetcode", "hackerrank", "geeksforgeeks", "w3schools", "notes", "pdf",
    "assignment", "course", "study", "lecture", "student", "students"
  ]
};

// Pull clean domain name without "www."
function extractDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

// Pull meaningful words from a tab's title and URL
function extractKeywords(tab) {
  let text = tab.title || "";

  try {
    const parsed = new URL(tab.url);
    // Include domain name + URL path (e.g., "/sql/sql_join.asp")
    text += " " + parsed.hostname + " " + parsed.pathname;
  } catch {
    // Ignore invalid URLs
  }

  // Split into lowercase words containing only letters/numbers
  const rawWords = text.toLowerCase().match(/[a-z0-9]+/g) || [];
  const keywords = new Set();

  for (const word of rawWords) {
    if (word.length >= 2 && !STOP_WORDS.has(word) && !/^\d+$/.test(word)) {
      keywords.add(word);
    }
  }

  return keywords;
}

// Find the best matching built-in topic for a tab (or null if none)
function detectTopic(keywords) {
  let bestTopic = null;
  let bestScore = 0;

  for (const [topicName, topicWords] of Object.entries(TOPIC_RULES)) {
    let score = 0;
    for (const word of topicWords) {
      if (keywords.has(word)) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      bestTopic = topicName;
    }
  }

  return bestScore > 0 ? bestTopic : null;
}

// Capitalize the first letter of a word: "goa" -> "Goa"
function capitalize(word) {
  if (!word) return "Group";
  return word.charAt(0).toUpperCase() + word.slice(1);
}

// Pick a meaningful name for a dynamically clustered group
function generateClusterName(clusterItems) {
  const wordCounts = new Map();

  for (const item of clusterItems) {
    for (const word of item.keywords) {
      wordCounts.set(word, (wordCounts.get(word) || 0) + 1);
    }
  }

  // Find the keyword that appears in the most tabs in this cluster
  let topWord = "";
  let topCount = 0;
  for (const [word, count] of wordCounts.entries()) {
    if (count > topCount || (count === topCount && word.length > topWord.length)) {
      topCount = count;
      topWord = word;
    }
  }

  if (topCount >= 2 && topWord) {
    return capitalize(topWord);
  }

  // Fallback: use the main part of the first tab's domain
  const domainRoot = clusterItems[0].domain.split(".")[0];
  return capitalize(domainRoot);
}

// Main function: takes an array of Chrome tabs, returns { groups, ungrouped }
function groupTabs(tabs) {
  // Step 1: Analyze every tab once
  const analyzed = tabs.map((tab) => {
    const keywords = extractKeywords(tab);
    return {
      tab,
      domain: extractDomain(tab.url),
      keywords,
      topic: detectTopic(keywords)
    };
  });

  const groups = [];
  const remaining = [];

  // Step 2 (Layer 1): Bucket tabs by built-in topic
  const topicBuckets = new Map();
  for (const item of analyzed) {
    if (item.topic) {
      if (!topicBuckets.has(item.topic)) topicBuckets.set(item.topic, []);
      topicBuckets.get(item.topic).push(item);
    } else {
      remaining.push(item);
    }
  }

  // Only keep topic groups that have 2 or more tabs
  for (const [topicName, items] of topicBuckets.entries()) {
    if (items.length >= 2) {
      groups.push({
        name: topicName,
        tabs: items.map((i) => i.tab)
      });
    } else {
      // Only 1 tab matched this topic; let Layer 2 try to pair it
      remaining.push(items[0]);
    }
  }

  // Step 3 (Layer 2): Cluster remaining tabs by shared keywords or same website
  const visited = new Set();
  const ungrouped = [];

  for (let i = 0; i < remaining.length; i++) {
    if (visited.has(i)) continue;

    // Start a new cluster with tab i and pull in any related tabs
    const cluster = [remaining[i]];
    visited.add(i);

    for (let j = i + 1; j < remaining.length; j++) {
      if (visited.has(j)) continue;

      const a = remaining[i];
      const b = remaining[j];

      // Count how many keywords both tabs share
      let sharedKeywords = 0;
      for (const word of a.keywords) {
        if (b.keywords.has(word)) sharedKeywords++;
      }

      const sameDomain = a.domain && a.domain === b.domain;

      // Related if they share at least 1 meaningful keyword OR same website
      if (sharedKeywords >= 1 || sameDomain) {
        cluster.push(b);
        visited.add(j);
      }
    }

    if (cluster.length >= 2) {
      groups.push({
        name: generateClusterName(cluster),
        tabs: cluster.map((c) => c.tab)
      });
    } else {
      ungrouped.push(remaining[i].tab);
    }
  }

  // Step 4: Add an id, color, and enabled flag to every suggested group
  const formattedGroups = groups.map((group, index) => ({
    id: `group-${index + 1}`,
    name: group.name,
    color: CHROME_GROUP_COLORS[index % CHROME_GROUP_COLORS.length],
    enabled: true,
    tabs: group.tabs
  }));

  return {
    groups: formattedGroups,
    ungrouped
  };
}

// Main function: takes an array of Chrome tabs + optional saved domain rules
// Returns { groups, ungrouped }
function groupTabs(tabs, savedDomainRules = {}) {
  // Step 1: Analyze every tab once
  const analyzed = tabs.map((tab) => {
    const keywords = extractKeywords(tab);
    return {
      tab,
      domain: extractDomain(tab.url),
      keywords,
      topic: detectTopic(keywords)
    };
  });

  const groups = [];
  const afterSaved = [];

  // Step 2 (Layer 0): Apply the user's remembered domain -> group preferences first
  const savedBuckets = new Map();
  for (const item of analyzed) {
    const rememberedGroup = savedDomainRules[item.domain];
    if (rememberedGroup) {
      if (!savedBuckets.has(rememberedGroup)) savedBuckets.set(rememberedGroup, []);
      savedBuckets.get(rememberedGroup).push(item);
    } else {
      afterSaved.push(item);
    }
  }

  for (const [groupName, items] of savedBuckets.entries()) {
    groups.push({
      name: groupName,
      tabs: items.map((i) => i.tab)
    });
  }

  // Step 3 (Layer 1): Bucket remaining tabs by built-in topic
  const remaining = [];
  const topicBuckets = new Map();
  for (const item of afterSaved) {
    if (item.topic) {
      if (!topicBuckets.has(item.topic)) topicBuckets.set(item.topic, []);
      topicBuckets.get(item.topic).push(item);
    } else {
      remaining.push(item);
    }
  }

  // Only keep auto-detected topic groups that have 2 or more tabs
  for (const [topicName, items] of topicBuckets.entries()) {
    if (items.length >= 2) {
      groups.push({
        name: topicName,
        tabs: items.map((i) => i.tab)
      });
    } else {
      remaining.push(items[0]);
    }
  }

  // Step 4 (Layer 2): Cluster remaining tabs by shared keywords or same website
  const visited = new Set();
  const ungrouped = [];

  for (let i = 0; i < remaining.length; i++) {
    if (visited.has(i)) continue;

    const cluster = [remaining[i]];
    visited.add(i);

    for (let j = i + 1; j < remaining.length; j++) {
      if (visited.has(j)) continue;

      const a = remaining[i];
      const b = remaining[j];

      let sharedKeywords = 0;
      for (const word of a.keywords) {
        if (b.keywords.has(word)) sharedKeywords++;
      }

      const sameDomain = a.domain && a.domain === b.domain;

      if (sharedKeywords >= 1 || sameDomain) {
        cluster.push(b);
        visited.add(j);
      }
    }

    if (cluster.length >= 2) {
      groups.push({
        name: generateClusterName(cluster),
        tabs: cluster.map((c) => c.tab)
      });
    } else {
      ungrouped.push(remaining[i].tab);
    }
  }

 // Step 5: Sort tabs inside each group by most recently accessed first
  for (const group of groups) {
    group.tabs.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
  }

  // Sort the groups themselves so the group you used most recently appears first
  groups.sort((groupA, groupB) => {
    const latestA = groupA.tabs[0]?.lastAccessed || 0;
    const latestB = groupB.tabs[0]?.lastAccessed || 0;
    return latestB - latestA;
  });

  // Sort ungrouped tabs by most recently accessed first too
  ungrouped.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));

  // Step 6: Add an id, color, and enabled flag to every suggested group
  const formattedGroups = groups.map((group, index) => ({
    id: `group-${index + 1}`,
    name: group.name,
    color: CHROME_GROUP_COLORS[index % CHROME_GROUP_COLORS.length],
    enabled: true,
    tabs: group.tabs
  }));

  return {
    groups: formattedGroups,
    ungrouped
  };
}