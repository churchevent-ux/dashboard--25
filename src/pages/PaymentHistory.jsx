
import React, { useState, useEffect, useCallback } from "react";
import { collection, getDocs, doc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";
import * as XLSX from "xlsx";

const tableStyles = {
  th: {
    padding: "10px 8px",
    borderBottom: "2px solid #6c3483",
    color: "#6c3483",
    fontWeight: "bold",
    fontSize: 15,
    textAlign: "left"
  },
  td: {
    padding: "8px 8px",
    borderBottom: "1px solid #eee",
    fontSize: 14
  }
};

const PaymentHistory = () => {
  const [users, setUsers] = useState([]);
  const [filter, setFilter] = useState("today");
  const [selectedDate, setSelectedDate] = useState("");

  const fetchUsers = useCallback(async () => {
    try {
      const querySnapshot = await getDocs(collection(db, "users"));
      const userList = querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      setUsers(userList);
    } catch (err) {
      console.error("Error fetching users:", err);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleDelete = async (userId) => {
    if (!window.confirm("Are you sure you want to delete this payment record?")) return;
    try {
      const userDocRef = doc(db, "users", userId);
      await updateDoc(userDocRef, {
        feeStatus: "pending",
        feePaidAmount: null,
        feePaidAt: null,
      });
      fetchUsers();
    } catch (err) {
      alert("Error deleting payment record: " + err.message);
    }
  };

  // Get today's date string (YYYY-MM-DD)
  const todayStr = new Date().toISOString().slice(0, 10);
  let paidUsers = users.filter(u => u.feeStatus === "paid" && u.feePaidAt);
  // Sort by latest (descending date/time)
  paidUsers = paidUsers.sort((a, b) => {
    let dateA = a.feePaidAt;
    let dateB = b.feePaidAt;
    if (dateA && dateA.toDate) dateA = dateA.toDate();
    else if (typeof dateA === "string" || typeof dateA === "number") dateA = new Date(dateA);
    if (dateB && dateB.toDate) dateB = dateB.toDate();
    else if (typeof dateB === "string" || typeof dateB === "number") dateB = new Date(dateB);
    return (dateB || 0) - (dateA || 0);
  });
  if (filter === "today") {
    paidUsers = paidUsers.filter(u => {
      let paidDate = u.feePaidAt;
      if (paidDate && paidDate.toDate) paidDate = paidDate.toDate();
      else if (typeof paidDate === "string" || typeof paidDate === "number") paidDate = new Date(paidDate);
      return paidDate && paidDate.toISOString().slice(0, 10) === todayStr;
    });
  } else if (filter === "date" && selectedDate) {
    paidUsers = paidUsers.filter(u => {
      let paidDate = u.feePaidAt;
      if (paidDate && paidDate.toDate) paidDate = paidDate.toDate();
      else if (typeof paidDate === "string" || typeof paidDate === "number") paidDate = new Date(paidDate);
      return paidDate && paidDate.toISOString().slice(0, 10) === selectedDate;
    });
  }

  return (
    <div style={{ maxWidth: 2000, margin: "40px auto", background: "#fff", borderRadius: 12, boxShadow: "0 2px 16px #eee", padding: 32 }}>
      <h2 style={{ color: "#6c3483", textAlign: "center", marginBottom: 32 }}>Payment History</h2>
      <div style={{ display: "flex", justifyContent: "center", gap: 16, marginBottom: 32, flexWrap: "wrap" }}>
        <button
          style={{
            padding: "10px 24px",
            borderRadius: 8,
            border: filter === "today" ? "2px solid #6c3483" : "2px solid #ccc",
            background: filter === "today" ? "#6c3483" : "#fff",
            color: filter === "today" ? "#fff" : "#6c3483",
            fontWeight: "bold",
            fontSize: 16,
            cursor: "pointer"
          }}
          onClick={() => setFilter("today")}
        >
          Today's Payments
        </button>
        <button
          style={{
            padding: "10px 24px",
            borderRadius: 8,
            border: filter === "all" ? "2px solid #6c3483" : "2px solid #ccc",
            background: filter === "all" ? "#6c3483" : "#fff",
            color: filter === "all" ? "#fff" : "#6c3483",
            fontWeight: "bold",
            fontSize: 16,
            cursor: "pointer"
          }}
          onClick={() => setFilter("all")}
        >
          All Payments
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input
            type="date"
            value={selectedDate}
            onChange={e => {
              setSelectedDate(e.target.value);
              setFilter("date");
            }}
            style={{
              padding: "8px 12px",
              borderRadius: 6,
              border: "2px solid #6c3483",
              fontSize: 16
            }}
          />
        </div>
        <button
          style={{
            padding: "10px 24px",
            borderRadius: 8,
            background: "#28a745",
            color: "#fff",
            fontWeight: "bold",
            fontSize: 16,
            cursor: "pointer",
            border: "none"
          }}
          onClick={() => {
            // Export paidUsers to Excel
            const data = paidUsers.map(u => {
              let paidDate = u.feePaidAt;
              if (paidDate && paidDate.toDate) paidDate = paidDate.toDate();
              else if (typeof paidDate === "string" || typeof paidDate === "number") paidDate = new Date(paidDate);
              return {
                Name: u.participantName || u.name,
                ID: u.uniqueId || u.studentId || u.id,
                Email: u.email,
                Amount: u.feePaidAmount,
                Date: paidDate ? paidDate.toLocaleString() : "-"
              };
            });
            const ws = XLSX.utils.json_to_sheet(data);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Payments");
            let fileName = "payments";
            if (filter === "today") fileName += "_today";
            else if (filter === "date" && selectedDate) fileName += `_${selectedDate}`;
            fileName += ".xlsx";
            XLSX.writeFile(wb, fileName);
          }}
        >
          Download Excel
        </button>
      </div>
      {paidUsers.length === 0 ? (
        <div style={{ marginTop: 40, textAlign: "center", color: "#888" }}>No payment records found.</div>
      ) : (
        <div style={{ maxHeight: 600, overflowY: "auto", borderRadius: 8, border: "1px solid #eee", padding: 20 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "#f4f4f4" }}>
                <th style={tableStyles.th}>Name</th>
                <th style={tableStyles.th}>ID</th>
                <th style={tableStyles.th}>Email</th>
                <th style={tableStyles.th}>Amount</th>
                <th style={tableStyles.th}>Date</th>
                                <th style={tableStyles.th}>Date & Time</th>
                                "Date & Time": paidDate ? paidDate.toLocaleString() : "-"
                <th style={tableStyles.th}>Action</th>
              </tr>
            </thead>
            <tbody>
              {paidUsers.map(u => {
                let paidDate = u.feePaidAt;
                if (paidDate && paidDate.toDate) paidDate = paidDate.toDate();
                else if (typeof paidDate === "string" || typeof paidDate === "number") paidDate = new Date(paidDate);
                return (
                  <tr key={u.id}>
                    <td style={tableStyles.td}>{u.participantName || u.name}</td>
                    <td style={tableStyles.td}>{u.uniqueId || u.studentId || u.id}</td>
                    <td style={tableStyles.td}>{u.email}</td>
                    <td style={tableStyles.td}>AED {u.feePaidAmount}</td>
                    <td style={tableStyles.td}>{paidDate ? paidDate.toLocaleString() : "-"}</td>
                    <td style={tableStyles.td}>
                      <button
                        style={{
                          background: "#e74c3c",
                          color: "#fff",
                          border: "none",
                          borderRadius: 6,
                          padding: "6px 14px",
                          fontWeight: "bold",
                          cursor: "pointer"
                        }}
                        onClick={() => handleDelete(u.id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>

  );
}

export default PaymentHistory;
