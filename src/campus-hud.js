const conditions = {
  0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast',
  45: 'Fog', 48: 'Freezing fog',
  51: 'Drizzle', 53: 'Drizzle', 55: 'Heavy drizzle',
  56: 'Freezing drizzle', 57: 'Freezing drizzle',
  61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
  66: 'Freezing rain', 67: 'Freezing rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains',
  80: 'Showers', 81: 'Showers', 82: 'Heavy showers',
  85: 'Snow showers', 86: 'Heavy snow showers',
  95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Thunderstorm with hail',
};
const weatherUrl = 'https://api.open-meteo.com/v1/forecast?latitude=29.7174&longitude=-95.4018&current=temperature_2m,weather_code&temperature_unit=fahrenheit';
const refreshInterval = 15 * 60 * 1000;
let lastWeatherRequest = -Infinity;

export function updateCampusWeather(label) {
  async function refresh() {
    if (Date.now() - lastWeatherRequest < refreshInterval) return;
    lastWeatherRequest = Date.now();
    try {
      const response = await fetch(weatherUrl, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error('Weather request failed');
      const { current } = await response.json();
      if (!Number.isFinite(current?.temperature_2m)) throw new Error('Missing temperature');
      const condition = conditions[current.weather_code];
      const temperature = Math.round(current.temperature_2m) + '°F';
      label.textContent = condition ? `${condition} · ${temperature}` : temperature;
    } catch {
      label.textContent = 'Weather unavailable';
    }
  }

  if (lastWeatherRequest === -Infinity) setInterval(refresh, refreshInterval);
  void refresh();
}

export function installCampusChat($, clearInput, focusScene) {
  const toggle = $('chat-toggle');
  const panel = $('chat-panel');
  const input = $('chat-message');
  const log = $('chat-log');
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('rice-campus-chat') : null;

  function addMessage(message) {
    if (typeof message?.text !== 'string' || !message.text.trim() || message.text.length > input.maxLength) return;
    const line = document.createElement('p');
    const author = document.createElement('strong');
    author.textContent = typeof message.name === 'string' ? message.name.slice(0, 24) : 'Owl';
    line.append(author, document.createTextNode(' ' + message.text));
    log.append(line);
    if (log.childElementCount > 60) log.firstElementChild.remove();
    log.scrollTop = log.scrollHeight;
  }

  if (channel) channel.onmessage = event => addMessage(event.data);
  else $('chat-scope').textContent = 'Messages stay in this tab.';

  function show() {
    clearInput();
    panel.hidden = false;
    toggle.hidden = true;
    toggle.setAttribute('aria-expanded', 'true');
    log.scrollTop = log.scrollHeight;
    input.focus({ preventScroll: true });
  }

  function close(restoreFocus = true) {
    if (panel.hidden) return;
    toggle.hidden = false;
    toggle.setAttribute('aria-expanded', 'false');
    panel.hidden = true;
    if (restoreFocus) focusScene();
  }

  toggle.onclick = show;
  $('chat-close').onclick = () => { close(false); toggle.focus(); };
  $('chat-form').onsubmit = event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    const message = { name: $('player-name').textContent.trim() || 'Owl', text };
    addMessage(message);
    channel?.postMessage(message);
    input.value = '';
    input.focus();
  };

  return { show, close, get open() { return !panel.hidden; } };
}
