import type { EngineerMessage } from "../engineer/messageEngine";

// Instellingen voor het berichtenpaneel.
interface RaceEngineerMessagesProps {
  messages: EngineerMessage[];
  onClear: () => void;
}

/**
 * Toont de meldingen van de Race Engineer.
 *
 * De nieuwste melding staat bovenaan.
 * Het component genereert zelf geen meldingen.
 */
export default function RaceEngineerMessages({
  messages,
  onClear,
}: RaceEngineerMessagesProps) {
  return (
    <section className="panel engineer-panel">
      <div className="engineer-heading">
        <div>
          <h2>Race Engineer — Live Messages</h2>
          <p>Automatic race updates and strategy advice</p>
        </div>

        <button
          className="engineer-clear"
          onClick={onClear}
          disabled={messages.length === 0}
        >
          Clear Messages
        </button>
      </div>

      <div className="engineer-message-list">
        {messages.length === 0 ? (
          <p className="engineer-empty">
            No messages yet. Start a simulation to receive
            race updates.
          </p>
        ) : (
          messages.map((message) => (
            <div
              className={`engineer-message engineer-${message.type}`}
              key={message.id}
            >
              <div className="engineer-message-top">
                <strong>{message.title}</strong>

                <span>
                  {message.lap !== null
                    ? `Lap ${message.lap}`
                    : "Session"}
                </span>
              </div>

              <p>{message.text}</p>

              <span className="engineer-message-time">
                {message.timestamp}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
