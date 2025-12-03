import React, { useState, useEffect } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase";
import { sendAutoReplyEmail } from "../utils/email";
import { FaEnvelope, FaCheckCircle, FaTimesCircle, FaSpinner } from "react-icons/fa";

const SendEmail = () => {
  const [users, setUsers] = useState([]);
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [sending, setSending] = useState(false);
  const [results, setResults] = useState([]);
  const [filter, setFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [emailedUserIds, setEmailedUserIds] = useState(new Set()); // Track already emailed users

  // Capitalize first letter of each word
  const capitalizeName = (name) =>
    name
      ? name
          .split(" ")
          .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
          .join(" ")
      : "";

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const snapshot = await getDocs(collection(db, "users"));
        const data = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
        setUsers(data);
      } catch (err) {
        console.error("Error fetching users:", err);
      }
    };
    fetchUsers();
  }, []);

  const toggleSelectAll = () => {
    if (selectedUsers.length === filteredUsers.length) {
      setSelectedUsers([]);
    } else {
      setSelectedUsers(filteredUsers.map((u) => u.id));
    }
  };

  const toggleSelectUser = (id) => {
    setSelectedUsers((prev) =>
      prev.includes(id) ? prev.filter((uid) => uid !== id) : [...prev, id]
    );
  };

  const handleSendEmails = async () => {
    // Prevent multiple simultaneous sends
    if (sending) {
      console.log('Already sending emails, please wait...');
      return;
    }

    if (!selectedUsers.length) {
      alert("Please select at least one user to send email to");
      return;
    }

    // Filter out users who have already been emailed in this session
    const usersToEmail = selectedUsers.filter(id => !emailedUserIds.has(id));
    
    if (usersToEmail.length === 0) {
      alert("All selected users have already been sent emails in this session. Please refresh the page to reset.");
      return;
    }

    if (usersToEmail.length < selectedUsers.length) {
      const alreadyEmailed = selectedUsers.length - usersToEmail.length;
      if (!window.confirm(`${alreadyEmailed} user(s) have already been emailed and will be skipped. Continue with ${usersToEmail.length} user(s)?`)) {
        return;
      }
    }

    // Show confirmation with actual user names
    const selectedUserData = users.filter((u) => usersToEmail.includes(u.id));
    const userNames = selectedUserData.map(u => u.participantName || u.name).slice(0, 10).join('\n• ');
    const moreCount = selectedUserData.length > 10 ? `\n• ... and ${selectedUserData.length - 10} more` : '';
    
    // FIRST CONFIRMATION - Show user list
    const firstConfirm = window.confirm(
      `⚠️ WARNING: You are about to send ${selectedUserData.length} email(s)\n\n` +
      `Recipients:\n• ${userNames}${moreCount}\n\n` +
      `Template: Auto-Reply-registered\n\n` +
      `Do you want to continue?`
    );
    
    if (!firstConfirm) {
      return;
    }
    
    // SECOND CONFIRMATION - Type to confirm
    const typedConfirmation = window.prompt(
      `⚠️ FINAL CONFIRMATION ⚠️\n\n` +
      `You are about to send ${selectedUserData.length} email(s).\n\n` +
      `Type exactly: SEND ${selectedUserData.length}\n\n` +
      `(This will prevent accidental sends)`
    );
    
    if (typedConfirmation !== `SEND ${selectedUserData.length}`) {
      alert('Email sending cancelled - confirmation text did not match.');
      return;
    }

    setSending(true);
    setResults([]);

    const emailResults = [];
    
    // Safety limit - prevent sending more than 100 emails at once
    if (selectedUserData.length > 100) {
      if (!window.confirm(`WARNING: You are about to send ${selectedUserData.length} emails. This may take a long time and could trigger rate limits. Continue?`)) {
        setSending(false);
        return;
      }
    }

    const newEmailedIds = new Set(emailedUserIds);
    let emailsSent = 0;
    for (const user of selectedUserData) {
      try {
        // Safety check - stop if somehow more than 200 emails sent
        if (emailsSent >= 200) {
          console.error('SAFETY LIMIT: Stopped at 200 emails');
          alert('SAFETY LIMIT REACHED: Stopped sending at 200 emails to prevent abuse');
          break;
        }
        
        // Validate email exists
        if (!user.email || !user.email.includes('@')) {
          throw new Error('Invalid email address');
        }
        
        console.log(`Sending email ${emailsSent + 1}/${selectedUserData.length} to:`, user.email);
        
        await sendAutoReplyEmail({
          toEmail: user.email,
          toName: user.participantName || user.name,
          message: '', // Template will handle the message
          subject: 'Registration Confirmation', // Template will handle subject
        });
        
        console.log('Email sent successfully to:', user.email);
        emailsSent++;
        
        // Mark this user as emailed
        newEmailedIds.add(user.id);
        
        emailResults.push({
          email: user.email,
          name: user.participantName || user.name,
          status: "success",
        });
      } catch (error) {
        console.error(`Failed to send email to ${user.email}:`, error);
        console.error('Error details:', error.text || error.message);
        
        emailResults.push({
          email: user.email,
          name: user.participantName || user.name,
          status: "failed",
          error: error.text || error.message || 'Unknown error',
        });
      }
      // Small delay to avoid rate limiting
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    setResults(emailResults);
    setEmailedUserIds(newEmailedIds); // Save the list of emailed users
    setSending(false);
    
    const successCount = emailResults.filter((r) => r.status === "success").length;
    const failedCount = emailResults.filter((r) => r.status === "failed").length;
    
    // Clear selected users to prevent accidental re-send
    setSelectedUsers([]);
    
    alert(`Emails sent!\nSuccess: ${successCount}\nFailed: ${failedCount}\nTotal sent: ${emailsSent}\n\nNote: These users will not be emailed again until you refresh the page.`);
  };

  // Filter users
  let filteredUsers = users.filter((user) => {
    const matchesFilter =
      filter === "all" ||
      (filter === "online" && user.inSession) ||
      (filter === "offline" && !user.inSession);

    const matchesCategory =
      categoryFilter === "all" ||
      (categoryFilter === "kids" && user.category === "Kids") ||
      (categoryFilter === "teen" && user.category === "Teen");

    const matchesSearch =
      user.participantName?.toLowerCase().includes(search.toLowerCase()) ||
      user.email?.toLowerCase().includes(search.toLowerCase()) ||
      user.uniqueId?.toString().includes(search) ||
      user.studentId?.toString().includes(search);

    return matchesFilter && matchesCategory && matchesSearch;
  });

  return (
    <div style={styles.container}>
      <h2 style={styles.title}>
        <FaEnvelope style={{ marginRight: 10 }} />
        Send Auto-Reply Registration Email
      </h2>

      <div style={styles.infoBox}>
        <p style={styles.infoText}>
          📧 <strong>Email Template:</strong> Auto-Reply-registered (template_b7zcbv3)
        </p>
        <p style={styles.infoText}>
          ℹ️ Select users below and click "Send Emails" - the template will automatically handle the email content.
        </p>
        <p style={styles.selectedCount}>
          <strong>{selectedUsers.length}</strong> user(s) selected
        </p>
        <button
          onClick={handleSendEmails}
          disabled={sending || !selectedUsers.length}
          style={{
            ...styles.sendButton,
            opacity: sending || !selectedUsers.length ? 0.6 : 1,
            cursor: sending || !selectedUsers.length ? "not-allowed" : "pointer",
          }}
        >
          {sending ? (
            <>
              <FaSpinner style={{ marginRight: 8, animation: "spin 1s linear infinite" }} />
              Sending...
            </>
          ) : (
            <>
              <FaEnvelope style={{ marginRight: 8 }} />
              Send Emails to {selectedUsers.length} User(s)
            </>
          )}
        </button>
      </div>

      {results.length > 0 && (
        <div style={styles.resultsSection}>
          <h3 style={styles.resultsTitle}>Email Results:</h3>
          <div style={styles.resultsList}>
            {results.map((result, index) => (
              <div
                key={index}
                style={{
                  ...styles.resultItem,
                  borderLeft: result.status === "success" ? "4px solid #27ae60" : "4px solid #e74c3c",
                }}
              >
                <div style={styles.resultIcon}>
                  {result.status === "success" ? (
                    <FaCheckCircle style={{ color: "#27ae60", fontSize: 18 }} />
                  ) : (
                    <FaTimesCircle style={{ color: "#e74c3c", fontSize: 18 }} />
                  )}
                </div>
                <div style={styles.resultInfo}>
                  <p style={styles.resultName}>{result.name}</p>
                  <p style={styles.resultEmail}>{result.email}</p>
                  {result.error && <p style={styles.resultError}>{result.error}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={styles.controls}>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} style={styles.select}>
          <option value="all">All Status</option>
          <option value="online">Online</option>
          <option value="offline">Offline</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          style={styles.select}
        >
          <option value="all">All Categories</option>
          <option value="kids">Kids (DGK)</option>
          <option value="teen">Teen (DGT)</option>
        </select>
        <input
          type="text"
          placeholder="🔍 Search by name, email or ID"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={styles.searchInput}
        />
        <button onClick={toggleSelectAll} style={styles.selectAllButton}>
          {selectedUsers.length === filteredUsers.length && filteredUsers.length > 0
            ? "Deselect All"
            : "Select All"}
        </button>
      </div>

      <div style={styles.usersWrapper}>
        <h3 style={styles.subtitle}>Select Users ({filteredUsers.length} total):</h3>
        {filteredUsers.length ? (
          filteredUsers.map((user, index) => {
            const alreadyEmailed = emailedUserIds.has(user.id);
            return (
            <div
              key={user.id}
              style={{
                ...styles.userCard,
                backgroundColor: alreadyEmailed 
                  ? "#f0f0f0" 
                  : selectedUsers.includes(user.id) 
                    ? "#e8f5e9" 
                    : "#fff",
                borderColor: alreadyEmailed
                  ? "#999"
                  : selectedUsers.includes(user.id) 
                    ? "#27ae60" 
                    : "#e0e0e0",
                opacity: alreadyEmailed ? 0.6 : 1,
              }}
              onClick={() => !alreadyEmailed && toggleSelectUser(user.id)}
            >
              <input
                type="checkbox"
                checked={selectedUsers.includes(user.id)}
                onChange={() => toggleSelectUser(user.id)}
                disabled={alreadyEmailed}
                style={{...styles.checkbox, cursor: alreadyEmailed ? 'not-allowed' : 'pointer'}}
                onClick={(e) => e.stopPropagation()}
              />

              <div style={styles.userInfo}>
                <div style={styles.userHeader}>
                  <span style={styles.userIndex}>#{index + 1}</span>
                  <h4 style={styles.userName}>
                    {capitalizeName(user.participantName || user.name)}
                    {alreadyEmailed && <span style={styles.emailedBadge}> ✅ Emailed</span>}
                  </h4>
                  <span
                    style={{
                      ...styles.status,
                      backgroundColor: user.inSession ? "#27ae60" : "#7f8c8d",
                    }}
                  >
                    {user.inSession ? "Online" : "Offline"}
                  </span>
                </div>
                <div style={styles.userDetails}>
                  <p style={styles.userDetail}>
                    <strong>ID:</strong> {user.uniqueId || user.studentId}
                  </p>
                  <p style={styles.userDetail}>
                    <strong>Email:</strong> {user.email}
                  </p>
                  <p style={styles.userDetail}>
                    <strong>Category:</strong> {user.category || "N/A"}
                  </p>
                </div>
              </div>
            </div>
          )})
        ) : (
          <div style={styles.noUsers}>No users found.</div>
        )}
      </div>
    </div>
  );
};

const styles = {
  container: {
    padding: 20,
    fontFamily: "'Arial', sans-serif",
    background: "#f9f9f9",
    minHeight: "100vh",
  },
  title: {
    marginBottom: 20,
    fontSize: 28,
    fontWeight: 700,
    color: "#2c3e50",
    display: "flex",
    alignItems: "center",
  },
  infoBox: {
    backgroundColor: "#fff",
    padding: 24,
    borderRadius: 12,
    boxShadow: "0 4px 15px rgba(0,0,0,0.1)",
    marginBottom: 30,
  },
  infoText: {
    margin: "8px 0",
    fontSize: 15,
    color: "#2c3e50",
  },
  formGroup: {
    marginBottom: 20,
  },
  label: {
    display: "block",
    marginBottom: 8,
    fontSize: 16,
    fontWeight: 600,
    color: "#2c3e50",
  },
  input: {
    width: "100%",
    padding: 12,
    fontSize: 14,
    borderRadius: 8,
    border: "1px solid #ccc",
    boxSizing: "border-box",
  },
  textarea: {
    width: "100%",
    padding: 12,
    fontSize: 14,
    borderRadius: 8,
    border: "1px solid #ccc",
    boxSizing: "border-box",
    fontFamily: "'Arial', sans-serif",
    resize: "vertical",
  },
  selectedCount: {
    fontSize: 16,
    color: "#2980b9",
    marginBottom: 10,
  },
  sendButton: {
    padding: "12px 32px",
    backgroundColor: "#6c3483",
    color: "#fff",
    border: "none",
    borderRadius: 8,
    fontWeight: "bold",
    fontSize: 16,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    transition: "background-color 0.2s ease",
  },
  testButton: {
    padding: "8px 20px",
    backgroundColor: "#f39c12",
    color: "#fff",
    border: "none",
    borderRadius: 6,
    fontWeight: "bold",
    fontSize: 14,
    cursor: "pointer",
    whiteSpace: "nowrap",
  },
  resultsSection: {
    backgroundColor: "#fff",
    padding: 24,
    borderRadius: 12,
    boxShadow: "0 4px 15px rgba(0,0,0,0.1)",
    marginBottom: 30,
  },
  resultsTitle: {
    fontSize: 20,
    fontWeight: 700,
    color: "#2c3e50",
    marginBottom: 16,
  },
  resultsList: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  resultItem: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: 12,
    backgroundColor: "#f8f9fa",
    borderRadius: 8,
  },
  resultIcon: {
    display: "flex",
    alignItems: "center",
  },
  resultInfo: {
    flex: 1,
  },
  resultName: {
    margin: 0,
    fontSize: 14,
    fontWeight: 600,
    color: "#2c3e50",
  },
  resultEmail: {
    margin: "4px 0 0 0",
    fontSize: 13,
    color: "#7f8c8d",
  },
  resultError: {
    margin: "4px 0 0 0",
    fontSize: 12,
    color: "#e74c3c",
    fontStyle: "italic",
  },
  controls: {
    display: "flex",
    gap: 10,
    marginBottom: 20,
    flexWrap: "wrap",
    alignItems: "center",
  },
  select: {
    padding: 8,
    fontSize: 14,
    borderRadius: 6,
    border: "1px solid #ccc",
    minWidth: 140,
  },
  searchInput: {
    padding: 8,
    fontSize: 14,
    borderRadius: 6,
    border: "1px solid #ccc",
    flex: 1,
    minWidth: 200,
  },
  selectAllButton: {
    padding: "8px 16px",
    backgroundColor: "#3498db",
    color: "#fff",
    border: "none",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 14,
    fontWeight: "bold",
  },
  usersWrapper: {
    backgroundColor: "#fff",
    padding: 24,
    borderRadius: 12,
    boxShadow: "0 4px 15px rgba(0,0,0,0.1)",
  },
  subtitle: {
    fontSize: 20,
    fontWeight: 700,
    color: "#2c3e50",
    marginBottom: 16,
  },
  userCard: {
    padding: 16,
    borderRadius: 8,
    border: "2px solid #e0e0e0",
    marginBottom: 12,
    cursor: "pointer",
    transition: "all 0.2s ease",
    display: "flex",
    alignItems: "center",
    gap: 12,
  },
  checkbox: {
    width: 18,
    height: 18,
    cursor: "pointer",
  },
  userInfo: {
    flex: 1,
  },
  userHeader: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    marginBottom: 8,
  },
  userIndex: {
    fontSize: 14,
    fontWeight: 600,
    color: "#7f8c8d",
  },
  userName: {
    margin: 0,
    fontSize: 18,
    fontWeight: 700,
    color: "#2c3e50",
    flex: 1,
  },
  emailedBadge: {
    fontSize: 12,
    fontWeight: 600,
    color: "#27ae60",
    marginLeft: 8,
  },
  status: {
    fontSize: 12,
    fontWeight: 600,
    color: "#fff",
    padding: "4px 10px",
    borderRadius: 20,
    textTransform: "uppercase",
  },
  userDetails: {
    display: "flex",
    gap: 20,
    flexWrap: "wrap",
  },
  userDetail: {
    margin: 0,
    fontSize: 14,
    color: "#555",
  },
  noUsers: {
    textAlign: "center",
    padding: 40,
    color: "#7f8c8d",
    fontSize: 16,
  },
};

export default SendEmail;
