import { useEffect, useState } from 'react'

function average(values) {
    if (values.length === 0) return '—'
    return (values.reduce((total, value) => total + value, 0) / values.length).toFixed(1)
}

function formatDate(dateString) {
    //parse time
    const parts = String(dateString || '').split('-')
    if (parts.length !== 3) return dateString || '—'
    return `${parts[1]}/${parts[2]}/${parts[0]}`
}

export function Stats() {
    const [rounds, setRounds] = useState([])
    const [message, setMessage] = useState('')
    const [liveRounds, setLiveRounds] = useState([])
    const [connectionStatus, setConnectionStatus] = useState('Connecting')

    useEffect(() => {
        async function loadRounds() {
            try {
                const response = await fetch('/api/rounds')

                if (response.status === 401) {
                    setMessage('Please log in to view your statistics')
                    return
                }

                if (!response.ok) {
                    throw new Error('Failed to load rounds')
                }

                const savedRounds = await response.json()
                setRounds(savedRounds)
                setMessage('')
            } catch {
                setMessage('Unable to load your golf rounds')
            }
        }

        loadRounds()
    }, [])

    useEffect(() => {
        let socket
        let reconnectTimer
        let isMounted = true

        function connect() {
            const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
            socket = new WebSocket(`${protocol}//${window.location.host}/ws`)

            socket.addEventListener('open', () => {
                if (isMounted) setConnectionStatus('Connected')
            })

            socket.addEventListener('message', (event) => {
                try {
                    const data = JSON.parse(event.data)
                    if (data.type === 'round-created' && data.round) {
                        setLiveRounds((current) => [data.round, ...current].slice(0, 10))
                    }
                } catch {
                    // Ignore malformed messages and keep the live feed running.
                }
            })

            socket.addEventListener('close', () => {
                if (!isMounted) return
                setConnectionStatus('Reconnecting')
                reconnectTimer = window.setTimeout(connect, 3000)
            })

            socket.addEventListener('error', () => socket.close())
        }

        connect()
        return () => {
            isMounted = false
            window.clearTimeout(reconnectTimer)
            socket?.close()
        }
    }, [])

    const sortedRounds = [...rounds].sort((a, b) =>
        String(b.date || '').localeCompare(String(a.date || ''))
    )

    const scores = rounds.map((round) => Number(round.score)).filter((value) => Number.isFinite(value) && value > 0)
    const fairways = rounds.map((round) => round.fairways).filter((value) => value !== null && value !== '' && value !== undefined).map(Number).filter(Number.isFinite)
    const putts = rounds.map((round) => round.putts).filter((value) => value !== null && value !== '' && value !== undefined).map(Number).filter(Number.isFinite)

    //show the five recent rounds
    const recentRounds = sortedRounds.slice(0, 5).reverse()
    const highestScore = Math.max(1, ...recentRounds.map((round) => Number(round.score) || 0))

    return (
        <section id="stats">
            <h2>My Stats</h2>
            {message && <p role="status">{message}</p>}

            <div className="stats-cards">
                <div className="stat-card">
                    <h3>Average Score</h3>
                    <p>{average(scores)}</p>
                </div>
                <div className="stat-card">
                    <h3>Fairways Hit</h3>
                    <p>{fairways.length ? `${average(fairways)}%` : '—'}</p>
                </div>
                <div className="stat-card">
                    <h3>Average Putts</h3>
                    <p>{average(putts)}</p>
                </div>
                <div className="stat-card">
                    <h3>Rounds Logged</h3>
                    <p>{rounds.length}</p>
                </div>
            </div>

            <p>These stats are calculated from your saved golf rounds</p>
            <div className="stats-chart-container">
                <div className="stats-chart">
                    <h3>Recent Rounds</h3>
                    {recentRounds.length === 0 ? (
                        <p>No scores yet. Log a round to see your chart.</p>
                    ) : (
                        <div className="chart-bars">
                            {recentRounds.map((round, index) => (
                                <div
                                    className="bar"
                                    key={`${round.date}-${round.course}-${index}`}
                                    style={{ height: `${Math.max(10, (Number(round.score) / highestScore) * 85)}%` }}
                                    title={`${round.course} — ${formatDate(round.date)}: ${round.score}`}
                                >
                                    <span>{round.score}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            <hr />
            <h2>Saved Rounds</h2>
            <p>Your golf rounds are saved to your Roundly account</p>
            <table className="table table-striped table-hover">
                <thead>
                    <tr>
                        <th>Date</th>
                        <th>Course</th>
                        <th>Score</th>
                        <th>Fairways</th>
                        <th>Putts</th>
                    </tr>
                </thead>
                <tbody>
                    {sortedRounds.length === 0 ? (
                        <tr><td colSpan="5">No rounds saved yet. Visit Log a Round to add one.</td></tr>
                    ) : (
                        sortedRounds.map((round, index) => (
                            <tr key={`${round.date}-${round.course}-${index}`}>
                                <td>{formatDate(round.date)}</td>
                                <td>{round.course}</td>
                                <td>{round.score}</td>
                                <td>{round.fairways == null ? '—' : `${round.fairways}%`}</td>
                                <td>{round.putts == null ? '—' : round.putts}</td>
                            </tr>
                        ))
                    )}
                </tbody>
            </table>

            <hr />
            <h2>Live Round Updates</h2>
            <p role="status">Live score connection: <strong>{connectionStatus}</strong></p>
            <div className="live-updates" aria-live="polite">
                {liveRounds.length === 0 ? (
                    <p>New scores shared by Roundly golfers will appear here while you are connected.</p>
                ) : (
                    liveRounds.map((round) => (
                        <p key={round.id}>
                            <strong>{round.course}</strong> — score {round.score} ({formatDate(round.date)})
                        </p>
                    ))
                )}
            </div>
        </section>
    );
}
